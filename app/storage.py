"""Local SQLite storage and transactions for Astra. No servers, shell or network."""
from __future__ import annotations

from contextlib import closing
import json
import os
from pathlib import Path
import re
import sqlite3
import time
import uuid
import rapport
import personas

from boards import team_boards

ROOT = Path(__file__).resolve().parent
TIMEOUT = 180
TYPING_SECONDS = 25
ACTIVE = {"working", "waiting", "idle", "paused"}
HISTORY = {"completed", "failed", "disconnected"}
STATUS_ALIASES = {"blocked": "waiting", "interrupted": "disconnected"}
VALID_STATUSES = ACTIVE | HISTORY | set(STATUS_ALIASES)
CREATURES = ("astra", "lyra", "orion", "sage", "sol", "echo")
MOODS = ("happy excited content curious focused thinking confused frustrated concerned "
         "overwhelmed waiting relieved accomplished inspired resting "
         "relaxed determined bored disappointed patient neutral "
         "joyful delighted amused playful giggly proud triumphant grateful touched affectionate bashful sheepish hopeful optimistic confident calm serene sleepy dreamy pensive absorbed analytical intrigued surprised astonished awestruck eager hesitant skeptical puzzled uneasy nervous anxious startled embarrassed sad tearful wistful discouraged annoyed angry exasperated resolute").split()
USER = "@user"
MAX_MESSAGE_ID = 2**63 - 1
ARRAYS = "collaborators files completed pending blockers findings dependencies capabilities".split()
CONDITIONS = "conditions confidence helps improvements difficulties".split()
TEXT = ("name role task activity preferences personality model reasoning parent reason need resources "
        "mood source creature status").split() + CONDITIONS
SIGNALS = set(TEXT + ARRAYS + ["public_summary", "attention"]) - {"source", "parent", "name"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
 id TEXT PRIMARY KEY, project TEXT NOT NULL, name TEXT NOT NULL,
 created REAL NOT NULL, archived REAL DEFAULT 0, slots INTEGER
);
CREATE TABLE IF NOT EXISTS agents (
 session TEXT REFERENCES sessions ON DELETE CASCADE,
 id TEXT NOT NULL, started REAL NOT NULL, seen REAL NOT NULL,
 status TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(session,id)
);
CREATE INDEX IF NOT EXISTS seen_status ON agents(seen,status);
CREATE TABLE IF NOT EXISTS identities (id TEXT PRIMARY KEY, custom TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT, session TEXT REFERENCES sessions ON DELETE CASCADE,
 sender TEXT NOT NULL, time REAL NOT NULL, is_group INTEGER NOT NULL, payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS chat ON messages(session,id);
CREATE TABLE IF NOT EXISTS deliveries (
 message INTEGER REFERENCES messages ON DELETE CASCADE, target TEXT NOT NULL, ack REAL,
 PRIMARY KEY(message,target)
);
CREATE INDEX IF NOT EXISTS inbox ON deliveries(target,ack,message);
CREATE TABLE IF NOT EXISTS events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, session TEXT REFERENCES sessions ON DELETE CASCADE,
 agent TEXT NOT NULL, type TEXT NOT NULL, severity TEXT NOT NULL, text TEXT NOT NULL,
 time REAL NOT NULL, task TEXT NOT NULL, details TEXT NOT NULL, source TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity ON events(session,id);
PRAGMA user_version=1;
"""


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def clean(value, limit=4096, required=False):
    if not isinstance(value, str) or len(value) > limit or "\0" in value:
        raise ValueError(f"Expected text up to {limit} characters.")
    if required and not value.strip():
        raise ValueError("A non-empty value is required.")
    return value


def display_status(data, status):
    """Treat the persisted operational status as authoritative for older clients."""
    label = data.get("displayStatus")
    return label if STATUS_ALIASES.get(label) == status else status


def identifier(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_:/.-]{1,180}", value):
        raise ValueError("Use a stable agent ID with letters, digits or _ : / . -")
    if value in ("__proto__", "constructor", "prototype"):
        raise ValueError("Reserved ID.")
    return value


def bounded_int(value, maximum):
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= maximum:
        raise ValueError(f"Expected an integer between 0 and {maximum}.")
    return value


def message_number(value):
    """Keep decimal CLI IDs, but never truncate a float or treat True as ID 1."""
    if isinstance(value, str) and re.fullmatch(r"[0-9]{1,19}", value):
        value = int(value)
    return bounded_int(value, MAX_MESSAGE_ID)


def clear_typing(data):
    for field in ("typing_reply", "typing_until", "typing_board"):
        data.pop(field, None)


def database():
    path = Path(os.environ.get("ASTRA_DB") or "data/astra.sqlite3")
    path = (ROOT / path).resolve()
    if not path.is_relative_to(ROOT):
        raise ValueError("Keep the Astra database inside its application folder.")
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=8, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    if db.execute("PRAGMA user_version").fetchone()[0] == 0:
        try:
            db.execute("PRAGMA journal_mode=WAL")
        except sqlite3.OperationalError:
            # A simultaneous first launch may already be initialising the journal.
            pass
        db.executescript(SCHEMA)
    return db


def profile_picture():
    """Read the desktop-only thumbnail once, outside bridge snapshots."""
    with closing(database()) as db:
        row = db.execute("SELECT value FROM kv WHERE key='profile_picture' AND length(value)<110000").fetchone()
    return json.loads(row[0]) if row else ""


def dispatch(op, params=None, *, picture=None):
    """One atomic operation per connection. Invoke on a worker thread in GUI clients."""
    p = {} if params is None else params
    if not isinstance(p, dict) or len(encode(p).encode("utf-8")) > 1048576:
        raise ValueError("Parameters must be a JSON object up to 1 MiB.")
    with closing(database()) as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            store = Store(db)
            result = store.run(op, p)
            # Only Qt supplies this keyword after a local picker selection.
            # Keep picture bytes out of the generic bridge payload and results.
            if op == "settings" and picture is not None:
                if not isinstance(picture, str) or len(picture)>108000 or (picture and not picture.startswith("data:image/png;base64,")):
                    raise ValueError("Invalid profile picture.")
                store.put("profile_picture", picture)
            if store.changed:
                store.put("revision", store.revision + 1)
                if op == "snapshot":
                    result["revision"] = store.revision + 1
            if getattr(store,"rapport_changed",False) or store.get("summary_pending",False):
                try:
                    rapport.mirror(store)
                    db.execute("DELETE FROM kv WHERE key='summary_pending'")
                except OSError:
                    store.put("summary_pending",True)
            db.commit()
            return result
        except Exception:
            db.rollback()
            raise


class Store:
    def __init__(self, db):
        self.db = db
        self.sql = db.execute
        self.now = time.time()
        self.revision = self.get("revision", 0)
        self.changed = False
        self.settings = self.get("settings", {})
        self.settings.setdefault("rapportEnabled",True)
        self.session = self.get("current")
        if self.session is None:
            self.create("Local workspace", "First session")
        self.maintain()
        rapport.maintain(self)

    def get(self, key, default=None):
        row = self.sql("SELECT value FROM kv WHERE key=?", (key,)).fetchone()
        return json.loads(row[0]) if row else default

    def put(self, key, value):
        result = self.sql("""INSERT INTO kv(key,value) VALUES (?,?)
                             ON CONFLICT(key) DO UPDATE SET value=excluded.value
                             WHERE kv.value<>excluded.value""", (key, encode(value)))
        if result.rowcount:
            self.changed = True

    def create(self, project, name, slots=None):
        if slots is not None:
            bounded_int(slots, 100000)
        self.session = uuid.uuid4().hex
        self.sql("INSERT INTO sessions VALUES (?,?,?,?,0,?)",
                 (self.session, clean(project, 120, True).strip(), clean(name, 120, True).strip(),
                  self.now, slots))
        self.put("current", self.session)
        return {"session": self.session}

    def sessions(self):
        rows = self.sql("SELECT * FROM sessions ORDER BY archived>0,created DESC")
        return [{"id": r["id"], "project": r["project"], "name": r["name"],
                 "created": r["created"], "archived": bool(r["archived"]), "slots": r["slots"]}
                for r in rows]

    def event(self, agent, kind, text, task="", details="", severity="info", source="bridge"):
        self.sql("""INSERT INTO events(session,agent,type,severity,text,time,task,details,source)
                 VALUES (?,?,?,?,?,?,?,?,?)""",
                 (self.session, agent, clean(kind, 80, True), clean(severity, 32, True),
                  clean(text, 65536, True), self.now, clean(task, 8192), clean(details, 262144),
                  clean(source, 120, True)))
        self.changed = True

    def maintain(self):
        # Clear expired worker reports on access, including revision-only reads.
        # This does not refresh worker contact or create a synthetic event.
        expired_typing = self.sql("""UPDATE agents SET data=json_remove(data,'$.typing_reply','$.typing_until','$.typing_board')
                                     WHERE status IN ('working','waiting','paused','idle')
                                     AND json_extract(data,'$.typing_until')<=?""", (self.now,))
        if expired_typing.rowcount:
            self.changed = True
        # Expiry is inferred from the last contact, never reported as task completion.
        current = self.session
        expired = self.sql("""SELECT session,id,data FROM agents WHERE seen<?
                           AND status IN ('working','waiting','paused','idle')""",
                           (self.now - TIMEOUT,)).fetchall()
        for row in expired:
            self.session = row["session"]
            data = json.loads(row["data"])
            data["attention"] = False
            clear_typing(data)
            data.update(reason="", mood="", need="",
                        activity="Connection timed out", inferred=True, displayStatus="disconnected",
                        public_summary="", public_summary_at=0)
            self.sql("UPDATE agents SET status='disconnected',data=? WHERE session=? AND id=?",
                     (encode(data), self.session, row["id"]))
            self.event(row["id"], "disconnected", "Connection timed out after three minutes.",
                       data["task"], severity="warning", source="inferred")
        self.session = current
        days = self.settings.get("retention", 0)
        if days:
            deleted = self.sql("DELETE FROM sessions WHERE archived>0 AND archived<? AND id<>?",
                               (self.now - days * 86400, current))
            if deleted.rowcount:
                self.changed = True

    def agent(self, key, required=True):
        r = self.sql("SELECT * FROM agents WHERE session=? AND id=?",
                     (self.session, identifier(key))).fetchone()
        if not r and required:
            raise ValueError("Agent not registered in this session.")
        return r

    def next_creature(self):
        # Registration does not need every historical worker's profile.
        used = {r[0] for r in self.sql("""SELECT json_extract(data,'$.creature') FROM agents
                                        WHERE session=? AND status IN ('working','waiting','paused','idle')""",
                                      (self.session,))}
        for creature in CREATURES:
            if creature not in used:
                return creature
        count = self.sql("SELECT COUNT(*) FROM agents WHERE session=?", (self.session,)).fetchone()[0]
        return CREATURES[count % len(CREATURES)]

    def roster(self):
        rows = self.sql("""SELECT a.*,i.custom FROM agents a LEFT JOIN identities i ON i.id=a.id
                          WHERE a.session=? ORDER BY started,id""", (self.session,))
        # All profiles share one KV object. Loading that object per worker made
        # the cost of a snapshot grow quadratically with the number of names.
        profiles = self.get(rapport.KEY, {}) if self.settings["rapportEnabled"] else None
        result = []
        for row in rows:
            data = json.loads(row["data"])
            # Old releases assigned a resting face on inferred timeouts. Ignore
            # those and any incomplete mood reports without rewriting history.
            if data.get("inferred") or not data.get("mood") or not data.get("reason", "").strip():
                data.update(mood="", reason="")
            data.setdefault("typing_until", 0)
            data.setdefault("typing_reply", 0)
            custom = json.loads(row["custom"] or "{}")
            data["personality"] = personas.guidance(data, custom, self.settings)
            data["rapport"] = None
            if profiles is not None:
                name = data["name"]
                record = profiles.get(rapport.identity(name))
                data["rapport"] = rapport.describe(record or rapport.base(name), data["personality"])
            result.append(dict(data, id=row["id"], started=row["started"], seen=row["seen"],
                               status=row["status"], displayStatus=display_status(data,row["status"]),
                               unread=0, custom=custom))
        return result

    def save(self, op, p):
        key = identifier(p.get("id") or uuid.uuid4().hex) if op == "register" else identifier(p.get("id"))
        previous = self.agent(key, op != "register")
        initial = previous is None
        if initial:
            clean(p.get("name"), 100, True)
            data = dict.fromkeys(TEXT, "")
            data.update({k: [] for k in ARRAYS})
            data.update(source="agent", attention=False, inferred=False, public_summary="", public_summary_at=0,
                        creature=self.next_creature())
            status = "idle"
        else:
            data = json.loads(previous["data"])
            status = previous["status"]
            if status in HISTORY and op != "register":
                raise ValueError("This agent is in History. Register again with the same ID to reconnect.")
            if op == "heartbeat":
                # Contact changes only the timestamp. Keep the potentially large
                # agent document and the rest of its indexes in place.
                if previous["seen"] != self.now:
                    self.sql("UPDATE agents SET seen=? WHERE session=? AND id=?",
                             (self.now, self.session, key))
                    self.changed = True
                return {"session":self.session, "id":key, "status":status,
                        "displayStatus":display_status(data,status), "seen":self.now, "timeout":TIMEOUT}
            if status in HISTORY:
                status = "idle"
                data.update(reason="", need="", mood="", activity="", attention=False, inferred=False,
                            displayStatus="idle", public_summary="", public_summary_at=0)
        # Sessions made by an earlier release remain valid without a schema migration.
        data["displayStatus"] = display_status(data, status)
        data.setdefault("public_summary", "")
        data.setdefault("public_summary_at", 0)
        old = dict(data)
        if op in ("register", "update", "complete", "disconnect", "fail", "pulse"):
            if "task" in p and p["task"] != old["task"]:
                data.update(dict.fromkeys(CONDITIONS, ""))
                data.update(activity="", mood="", reason="", attention=False, need="", blockers=[])
            for k in TEXT:
                if k in p and k not in ("status","source"):
                    data[k] = clean(p[k], 100 if k == "name" else 8192, k in ("name", "source"))
            for k in ARRAYS:
                if k in p:
                    if not isinstance(p[k], list) or len(p[k]) > 500:
                        raise ValueError(f"{k} must be an array of up to 500 strings.")
                    data[k] = [clean(v, 4096, True) for v in p[k]]
            if "attention" in p:
                if not isinstance(p["attention"], bool):
                    raise ValueError("attention must be true or false.")
                data["attention"] = p["attention"]
            if data["parent"]:
                identifier(data["parent"])
            for peer in data["collaborators"]:
                identifier(peer)
            display = {"complete": "completed", "disconnect": "disconnected", "fail": "failed"}.get(
                op, p.get("status", data["displayStatus"]))
            if not isinstance(display, str) or display not in VALID_STATUSES:
                raise ValueError("Unknown operational status.")
            status = STATUS_ALIASES.get(display, display)
            data["displayStatus"] = display
            transition = initial or display != old["displayStatus"] or previous["status"] in HISTORY
            if data["mood"] and data["mood"] not in MOODS:
                raise ValueError("Unknown mood. See docs/Integration.md.")
            if p.get("mood") and not p.get("reason","").strip():
                raise ValueError("A reported mood requires a reason.")
            if not p.get("mood") and (transition or op=="register" or "mood" in p or "reason" in p):
                data.update(mood="", reason="")
            if data["creature"] not in CREATURES:
                raise ValueError("Unknown creature identity.")
            # Only an explicit, short public line can become a summary. Neither
            # private chat nor the detailed event log is a source for this field.
            new_activity = "activity" in p or (op == "pulse" and p.get("text"))
            if transition or data["task"] != old["task"] or ("public_summary" not in p and new_activity):
                data.update(public_summary="", public_summary_at=0)
            if "public_summary" in p:
                public = " ".join(clean(p["public_summary"], 240).split())
                if public != data["public_summary"]:
                    data.update(public_summary=public, public_summary_at=self.now if public else 0)
            if status in HISTORY or (data.get("typing_board") and
                                     (op == "register" or data["parent"] != old["parent"])):
                clear_typing(data)
            if status in HISTORY:
                data.update(attention=False, need="", public_summary="", public_summary_at=0)
                data["activity"] = clean(p.get("activity") or p.get("text") or p.get("reason")
                                         or f"Agent reported {display}.", 8192)
                if status == "completed" and data["task"] and data["task"] not in data["completed"]:
                    data["completed"].append(data["task"])
            elif transition:
                if "need" not in p:
                    data["need"] = ""
                if "attention" not in p:
                    data["attention"] = status == "waiting" and bool(data["need"])
                if "activity" not in p:
                    data["activity"] = "" if p.get("mood") else p.get("reason", "")
            if op == "pulse" and p.get("text"):
                data["activity"] = clean(p["text"], 1000, True)
        elif op == "log":
            self.progress_event(key, p, data, "activity", p.get("text"))
            data["activity"] = p["text"][:8192]
            data.update(public_summary="", public_summary_at=0)
        started = self.now if initial or previous["status"] in HISTORY else previous["started"]
        self.sql("INSERT OR REPLACE INTO agents VALUES (?,?,?,?,?,?)",
                 (self.session, key, started, self.now, status, encode(data)))
        self.changed = True
        # An explicit worker check-in can attach to a new run even if the same
        # worker and coordinator IDs are still in the roster.
        changed_team = not initial and old["parent"] != data["parent"]
        if initial or previous["status"] in HISTORY or changed_team or (op == "register" and data["parent"]):
            if initial:
                kind, label = "registered", " joined."
            elif previous["status"] in HISTORY:
                kind, label = "reconnected", " reconnected."
            else:
                kind, label = "parent", " changed teams." if changed_team else " checked in."
            links = "Parent: " + data["parent"] if data["parent"] or changed_team else ""
            if changed_team:
                links += "\nPrevious: " + old["parent"]
            self.event(key, kind, data["name"] + label, data["task"], links)
        if data["task"] and old["task"] != data["task"]:
            self.event(key, "assignment", data["task"], data["task"], source=data["source"])
        if data.get("mood") and (old.get("mood"),old.get("reason")) != (data["mood"],data["reason"]):
            # Preserve the explanation even after this worker starts another assignment.
            self.event(key, "expression", data["mood"].capitalize()+" · "+data["reason"],data["task"],
                       source="Reported mood")
        if op == "pulse" and p.get("text"):
            self.progress_event(key, p, data, "progress", data["activity"])
        # A terminal pulse needs a lifecycle event as well as its progress log.
        progress_only = op == "pulse" and p.get("text") and status not in HISTORY
        if not progress_only and op in ("register", "update", "complete", "fail", "disconnect", "pulse") and (
                initial or previous["status"] != status or old != data):
            summary = (p.get("activity") or p.get("public_summary", "").strip() or p.get("reason")
                       or p.get("text") or f"Status reported as {display}.")
            if data["attention"] and data["need"]:
                summary += " " + data["need"]
            self.event(key, "attention" if data["attention"] else display, summary, data["task"],
                       p.get("details", ""), "error" if status == "failed" else
                       "warning" if data["attention"] else "info", data["source"])
        return {"session": self.session, "id": key, "status": status, "displayStatus": data["displayStatus"], "seen": self.now,
                "timeout": TIMEOUT}


    @staticmethod
    def team_guidance(parent):
        """Tell real workers where to send their own public handoffs."""
        return {
            "parent": parent,
            "guidance": (
                "Use the Team board for real handoffs, peer questions, replies and review results. "
                "Read board and use post for the whole team. Use send for specific recipients. "
                "Include reply for an answer. Keep DMs and private details out. "
                "Share a brief work-related mood and reason when relevant. "
                + ("Report your result to your coordinator before completing." if parent else
                   "When teammates join, ask for their results here and give specific feedback.")
            ),
        }

    def progress_event(self, key, params, data, default_kind, text):
        # A free-form progress label is not an operational status transition.
        kind = params.get("type", default_kind)
        source = "progress" if isinstance(kind, str) and kind in VALID_STATUSES else data["source"]
        self.event(key, kind, text, params.get("task", data["task"]),
                   params.get("details", ""), params.get("severity", "info"), source)

    def messages(self, *, target=None, sender=None, after=0, limit=None, shared_only=False):
        where = ["m.session=?", "m.id>?"]
        args = [self.session, after]
        if sender is not None:
            where.append("m.sender=?")
            args.append(sender)
        if shared_only:
            where.append("""(m.is_group=1 OR (m.sender<>? AND EXISTS
                         (SELECT 1 FROM deliveries r WHERE r.message=m.id AND r.target<>?)))""")
            args.extend((USER, USER))
        filters = " AND ".join(where)
        if target is not None:
            # Bound the inbox by message IDs *before* expanding all recipients.
            # A large broadcast must not evict the rest of the batch or lose receipts.
            query = f"""WITH batch AS (
                            SELECT m.id, (m.sender=? AND m.is_group=1) AS priority
                            FROM deliveries p JOIN messages m ON m.id=p.message
                            WHERE p.target=? AND p.ack IS NULL AND {filters}
                            ORDER BY priority DESC,m.id LIMIT ?)
                        SELECT m.*,d.target,d.ack FROM batch b
                        JOIN messages m ON m.id=b.id JOIN deliveries d ON d.message=m.id
                        ORDER BY b.priority DESC,m.id,d.rowid"""
            args = [USER, target, *args, limit or -1]
        else:
            query = f"""SELECT m.*,d.target,d.ack FROM messages m JOIN deliveries d ON d.message=m.id
                        WHERE {filters} ORDER BY m.id,d.rowid"""
        result = []
        for row in self.sql(query, args):
            if not result or row["id"] != result[-1]["id"]:
                if limit and len(result) >= limit:
                    break
                result.append(dict(json.loads(row["payload"]), id=row["id"], sender=row["sender"],
                                   group=bool(row["is_group"]), time=row["time"], targets=[],
                                   acked=[], receipts={}))
            result[-1]["targets"].append(row["target"])
            if row["ack"] is not None:
                result[-1]["acked"].append(row["target"])
                result[-1]["receipts"][row["target"]] = row["ack"]
        return result

    def board_chat(self, op, p):
        """Resolve current membership inside this transaction. Never broadcast a DM."""
        key = identifier(p.get("id"))
        if self.agent(key)["status"] not in ACTIVE:
            raise ValueError("An active teammate is required.")
        after = bounded_int(p.get("after", 0), MAX_MESSAGE_ID)
        # Exclude one-to-one user chats before loading any message content.
        # Replay membership for each post, including those from re-used IDs.
        posts = self.messages(after=after, shared_only=True) if op == "board" else []
        agents = self.roster()
        runs = team_boards(self.sql, self.session, agents, posts)
        people = {a["id"]:a for a in agents}
        run = people[key]["board"]
        if not any(b["id"] == run and b["ended"] is None for b in runs):
            raise ValueError("This Team board has closed.")
        if op == "board":
            visible = [m for m in posts if m.get("board") == run]
            page = visible[:40]
            for m in page:
                m["sender_name"] = people.get(m["sender"], {}).get("name", "User" if m["sender"] == USER else "Past agent")
            return dict(session=self.session, board=run, messages=page, more=len(visible)>len(page))
        if any(k in p for k in ("sender", "targets", "choice", "choices", "attachments", "action")):
            raise ValueError("Use post for team text or send for specific recipients.")
        peers = [a["id"] for a in agents if a["id"] != key and a["board"] == run and a["status"] in ACTIVE]
        if not peers:
            raise ValueError("No other teammates are active on this board.")
        if p.get("reply"):
            # Confirm the source is shared and belongs to this run before quoting it.
            mid = message_number(p["reply"])
            original = self.messages(after=mid-1,limit=1,shared_only=True)
            team_boards(self.sql, self.session, agents, original)
            if (not original or original[0]["id"] != mid or original[0].get("board") != run
                    or original[0]["sender"] == USER):
                raise ValueError("Reply to a post on your current Team board.")
        return self.send(dict(sender=key, targets=peers, group=True, text=p.get("text",""),
                              reply=p.get("reply")), board_reply=True)

    def typing_board(self, key, message):
        """Resolve one received post using the same run history as the dashboard."""
        # A delivery to this worker from another agent is a shared board post,
        # even when the sender addressed just one teammate. No chat text needed.
        if message["sender"] == USER:
            raise ValueError("Board typing requires a post from another agent.")
        post = dict(message, targets=[key])
        agents = self.roster()
        boards = team_boards(self.sql, self.session, agents, [post])
        members = {a["id"]: a["board"] for a in agents}
        run = post.get("board")
        if (not run or members.get(key) != run or members.get(post["sender"]) != run or
                not any(b["id"] == run and b["ended"] is None for b in boards)):
            raise ValueError("The post must belong to your current live Team board.")
        return run

    def send(self, p, action="", *, board_reply=False):
        sender = p.get("sender", USER)
        if sender != USER:
            self.save("heartbeat", {"id": sender})
        targets = p.get("targets", [] if sender == USER else [USER])
        if not isinstance(targets, list) or not targets or len(targets) > 1000:
            raise ValueError("Select one or more recipients.")
        if not all(isinstance(item, str) for item in targets):
            raise ValueError("Recipients must be agent IDs.")
        targets = list(dict.fromkeys(targets))
        if sender in targets:
            raise ValueError("Choose a recipient other than the sender.")
        for target in targets:
            if target != USER:
                row = self.agent(target)
                if action and action not in json.loads(row["data"])["capabilities"]:
                    raise ValueError(f"{target} does not support {action}.")
                if row["status"] in HISTORY and action and action != "recall":
                    raise ValueError("Only a recall request can be queued to this historical agent.")
        group = p.get("group", False)
        if not isinstance(group, bool):
            raise ValueError("group must be true or false.")
        group = group or len(targets) > 1
        text = clean(p.get("text", ""), 65536)
        attachments, choices = p.get("attachments", []), p.get("choices", [])
        for items, field, maximum in ((attachments, "name", 8), (choices, "label", 12)):
            if not isinstance(items, list) or len(items) > maximum:
                raise ValueError(f"Use at most {maximum} items.")
            for item in items:
                if not isinstance(item, dict):
                    raise ValueError("Expected attachment or choice objects.")
                clean(item.get(field), 512, True)
                if field == "name":
                    clean(item.get("path"), 32768, True)
                elif "color" in item and not re.fullmatch(r"#[0-9A-Fa-f]{6}", clean(item["color"], 7)):
                    raise ValueError("Swatches require a #RRGGBB colour.")
        if len({c["label"] for c in choices}) != len(choices):
            raise ValueError("Decision labels must be distinct.")
        choice = clean(p.get("choice") or "", 512)
        reply = p.get("reply") or None
        if reply is not None:
            row = self.sql("SELECT * FROM messages WHERE id=? AND session=?",
                           (message_number(reply), self.session)).fetchone()
            # A public reply was already checked against the current board, including
            # when the writer joined after the original delivery. Direct replies stay scoped.
            if not row or (not board_reply and row["sender"] not in targets + [sender]):
                raise ValueError("Reply directly to the original sender or include them in the group.")
            reply = row["id"]
            if not board_reply and row["sender"] != sender and not self.sql(
                    "SELECT 1 FROM deliveries WHERE message=? AND target=?", (reply, sender)).fetchone():
                raise ValueError("You did not receive that message.")
            if choice and choice not in [c["label"] for c in json.loads(row["payload"])["choices"]]:
                raise ValueError("This option was not offered on that message.")
            if choice:
                if targets != [row["sender"]]:
                    raise ValueError("Send the decision only to the agent who requested it.")
                # The surrounding BEGIN IMMEDIATE serialises even simultaneous desktop clients.
                # Return the original receipt on retry without duplicating delivery or events.
                previous = self.sql("""SELECT id,time,payload FROM messages
                                     WHERE session=? AND sender=? AND id>? ORDER BY id""",
                                    (self.session, sender, reply))
                for answer in previous:
                    item = json.loads(answer["payload"])
                    if item["reply"] != reply or not item["choice"]:
                        continue
                    if item["choice"] != choice:
                        raise ValueError("This decision is already answered. Send a change as a new message.")
                    return {"id": answer["id"], "session": self.session, "targets": targets,
                            "time": answer["time"], "duplicate": True}
        elif choice:
            raise ValueError("A decision needs a reply message ID.")
        if not text.strip() and not (action or choice or attachments or choices):
            raise ValueError("Type a message or choose a file.")
        if not text.strip():
            text = choice or action.capitalize() or ""
        payload = dict(text=text, choices=choices, choice=choice, action=action, reply=reply,
                       attachments=attachments)
        inserted = self.sql("""INSERT INTO messages(session,sender,time,is_group,payload)
                            VALUES (?,?,?,?,?)""",
                            (self.session, sender, self.now, int(group), encode(payload)))
        mid = inserted.lastrowid
        if sender==USER and not action and not choice and self.settings["rapportEnabled"]:
            rapport.feedback(self,targets,text,group)
        self.db.executemany("INSERT INTO deliveries(message,target) VALUES (?,?)",
                            [(mid, t) for t in targets])
        if sender != USER and (USER in targets or reply):
            data = json.loads(self.agent(sender)["data"])
            # A private reply must neither publish nor cancel a peer draft.
            if data.get("typing_board"):
                finished = reply == data.get("typing_reply")
            else:
                finished = USER in targets and bool(data.get("typing_reply"))
            decision = USER in targets and choices
            if finished:
                clear_typing(data)
            if decision:
                data.update(attention=True, need=clean(p.get("need") or text[:512] or "A decision is requested."))
            if finished or decision:
                self.sql("UPDATE agents SET data=? WHERE session=? AND id=?",
                         (encode(data), self.session, sender))
        kind = "request" if action else ("decision" if choices or choice else "message")
        peers = [t for t in targets if t != USER and sender != USER]
        if peers:
            self.event(sender, "collaboration",
                       f"Peer {kind} queued for " + ", ".join(peers)[:1024],
                       task=json.loads(self.agent(sender)["data"])["task"],
                       details=f"Message {mid} · {sender} → " + ", ".join(peers))
        else:
            self.event(sender, kind, f"{action or kind} queued for " + ", ".join(targets)[:1024],
                       details=f"Message {mid}")
        return {"id": mid, "session": self.session, "targets": targets, "time": self.now}

    def acknowledge(self, key, mid):
        row = self.sql("""SELECT m.sender,d.ack FROM messages m JOIN deliveries d
                        ON d.message=m.id WHERE m.session=? AND m.id=? AND d.target=?""",
                       (self.session, mid, key)).fetchone()
        if row is None:
            raise ValueError("No such message in this agent's inbox.")
        if row["ack"] is not None:
            return {"message": mid, "time": row["ack"]}
        self.sql("UPDATE deliveries SET ack=? WHERE message=? AND target=?", (self.now, mid, key))
        self.event(key, "ack", f"Receipt acknowledged for message {mid} from {row['sender']}.")
        return {"message": mid, "time": self.now}

    def events(self, limit=None):
        sql = "SELECT * FROM events WHERE session=? ORDER BY id DESC LIMIT ?"
        return [dict(r) for r in self.sql(sql, (self.session, limit or -1))][::-1]

    def run(self, op, p):
        if op in ("work", "pulse"):
            if not self.settings.get("workReporting", True):
                raise ValueError("Work check-ins are paused in Astra. Continue the user's task without reporting.")
            sid = p.get("session")
            if op == "work":
                if "id" in p:
                    raise ValueError("Use pulse with the session and ID already assigned to you.")
                task = clean(p.get("task"), 500, True).strip()
                parent = p.get("parent")
                if parent and not sid:
                    raise ValueError("A worker needs the coordinator's session ID.")
                if sid:
                    self.session = identifier(sid)
                else:
                    # A history view cannot receive work. Prefer the latest open session.
                    active = self.sql("SELECT id FROM sessions WHERE archived=0 ORDER BY id=? DESC,created DESC LIMIT 1",
                                      (self.session,)).fetchone()
                    if active:
                        if active["id"] != self.session:
                            self.session = active["id"]
                            self.put("current",self.session)
                    else:
                        self.create("ChatGPT Work", "Live swarm")
                if not self.sql("SELECT 1 FROM sessions WHERE id=? AND archived=0",(self.session,)).fetchone():
                    raise ValueError("This Work session is unavailable or archived.")
                if parent and self.agent(parent)["status"] not in ACTIVE:
                    raise ValueError("Parent is no longer active.")
                name = clean(p.get("name") if parent else p.get("name","Astra"),100,True)
                role = clean(p.get("role","ChatGPT Work agent" if parent else "ChatGPT Work coordinator"),120,True)
                initial = {k: p[k] for k in SIGNALS if k in p}
                initial.update(name=name,role=role,task=task,status="working",parent=parent or "")
                if not parent:
                    initial["creature"]="astra"
                key=self.save("register",initial)["id"]
            else:
                self.session=identifier(sid)
                key=identifier(p.get("id"))
                if not self.sql("SELECT 1 FROM sessions WHERE id=? AND archived=0",(self.session,)).fetchone():
                    raise ValueError("This Work session is unavailable or archived.")
                row=self.agent(key)
                if row["status"]=="disconnected" and json.loads(row["data"]).get("inferred"):
                    self.save("register",dict(id=key,status="working"))
                elif row["status"] in HISTORY:
                    raise ValueError("Assignment ended. A new assignment needs a new check-in.")
                if p.get("text") or SIGNALS.intersection(p):
                    report = {k: p[k] for k in SIGNALS | {"text","details","type","severity"} if k in p}
                    self.save("pulse",dict(report,id=key))
            inbox=self.run("inbox",dict(session=self.session,id=key))
            inbox["timeout"]=TIMEOUT
            if op == "work":
                inbox["team_board"] = self.team_guidance(parent or "")
            return inbox
        if op == "create":
            return self.create(p.get("project"), p.get("name"), p.get("slots"))
        if op == "settings":
            changes = p.get("settings", {})
            if not isinstance(changes, dict):
                raise ValueError("Expected a settings object.")
            if "retention" in changes:
                bounded_int(changes["retention"], 365000)
            if "rapportEnabled" in changes:
                rapport.set_paused(self, not changes["rapportEnabled"])
            self.settings.update(changes)
            self.put("settings", self.settings)
            return {"settings": self.settings}
        if op == "sessions":
            return {"session": self.session, "sessions": self.sessions()}
        if op == "gesture" and p.get("session") != self.session:
            raise ValueError("Choose a worker in the current session.")
        self.session = p.get("session") or self.session
        session = self.sql("SELECT * FROM sessions WHERE id=?", (self.session,)).fetchone()
        if not session:
            raise ValueError("This session does not exist.")
        if op == "gesture":
            row = self.agent(p.get("id"))
            if session["archived"] or row["status"] not in ACTIVE:
                raise ValueError("Only an active worker in an open session can receive a gesture.")
            return rapport.gesture(self, json.loads(row["data"])["name"], p.get("gesture"))
        if op == "switch":
            self.put("current", self.session)
            return {"session": self.session}
        if op == "archive":
            archived = p.get("archived", True)
            if not isinstance(archived, bool):
                raise ValueError("archived must be true or false.")
            if archived and any(a["status"] in ACTIVE for a in self.roster()):
                raise ValueError("Finish or disconnect the active agents before archiving.")
            self.sql("UPDATE sessions SET archived=? WHERE id=?",
                     (self.now if archived else 0, self.session))
            self.changed = True
            return {"session": self.session, "archived": archived}
        if op == "snapshot":
            if p.get("revision") == self.revision and not self.changed:
                return {"revision": self.revision, "session": self.session, "unchanged": True}
            agents = self.roster()
            rapport.ensure(self,agents)
            messages = self.messages()
            bubble_history=[dict(e) for e in self.sql("""SELECT id,agent,time,text FROM events
                            WHERE session=? AND type='work_bubble' AND source='Astra'
                            ORDER BY id""",(self.session,))]
            boards = team_boards(self.sql, self.session, agents, messages, bubble_history)
            lookup = {a["id"]: a for a in agents}
            unread = 0
            for msg in messages:
                if USER in msg["targets"] and USER not in msg["acked"]:
                    if msg["group"]:
                        unread += 1
                    elif msg["sender"] in lookup:
                        lookup[msg["sender"]]["unread"] += 1
            return dict(session=self.session, sessions=self.sessions(), agents=agents,bubbleHistory=bubble_history,
                        messages=messages, boards=boards, events=self.events(500), settings=self.settings,
                        unread=unread, revision=self.revision)
        if op == "roster":
            public = "id name role status displayStatus parent collaborators capabilities".split()
            return {"session": self.session, "agents": [
                {field: agent[field] for field in public} for agent in self.roster()]}
        if op == "events":
            return {"session": self.session, "events": self.events()}
        if op == "read":
            key = p.get("id")
            if key == "@swarm":
                where, args = "is_group=1", ()
            else:
                where, args = "is_group=0 AND sender=?", (identifier(key),)
            # A chat can display a subset of the messages for a reused worker.
            # Keep older run receipts intact even when the new run has a higher ID.
            if "ids" in p:
                ids = p["ids"]
                if not isinstance(ids, list) or len(ids)>400 or any(type(n) is not int for n in ids):
                    raise ValueError("Expected at most 400 message numbers.")
                if not ids:
                    return {"count":0}
                where += " AND id IN (" + ",".join("?" for _ in ids) + ")"
                args += tuple(message_number(n) for n in ids)
            high = message_number(p.get("through", MAX_MESSAGE_ID))
            cursor = self.sql("""UPDATE deliveries SET ack=? WHERE target=? AND ack IS NULL
                              AND message IN (SELECT id FROM messages WHERE session=? AND id<=?
                              AND """ + where + ")", (self.now, USER, self.session, high) + args)
            if cursor.rowcount:
                self.changed = True
            return {"count": cursor.rowcount}
        if op == "reset_rapport":
            agent=self.agent(identifier(p.get("id")))
            rapport.reset(self,json.loads(agent["data"])["name"])
            return {"reset":True}
        if op == "customize":
            key = identifier(p.get("id"))
            self.agent(key)
            custom = p.get("custom")
            if not isinstance(custom, dict):
                raise ValueError("Expected a customisation object.")
            row = self.sql("SELECT custom FROM identities WHERE id=?", (key,)).fetchone()
            result = json.loads(row[0]) if row else {}
            result.update(custom)
            self.sql("INSERT OR REPLACE INTO identities VALUES (?,?)", (key, encode(result)))
            self.changed = True
            return {"id": key, "custom": result}
        if op == "outbox":
            key = identifier(p.get("id"))
            self.agent(key)
            return {"messages": self.messages(sender=key, after=int(p.get("after", 0)))}
        if session["archived"]:
            raise ValueError("Restore this archived session before posting or registering.")
        if op in ("board", "post"):
            return self.board_chat(op, p)
        if op=="bubble_shown":
            # A rendered work bubble is an observation. It must not refresh
            # a worker's contact time, change its activity or mark anything read.
            key=identifier(p.get("id"))
            worker=self.agent(key)
            text=clean(p.get("text"),240,True)
            if worker["status"] not in ACTIVE or p.get("started")!=worker["started"]:
                return {"saved":False}
            if self.sql("""SELECT 1 FROM events WHERE session=? AND agent=? AND type='work_bubble'
                           AND source='Astra' AND text=? AND id>COALESCE((
                               SELECT id FROM events WHERE session=? AND agent=? AND source='bridge'
                               AND type IN ('registered','reconnected') ORDER BY id DESC LIMIT 1),0)
                           LIMIT 1""", (self.session,key,text,self.session,key)).fetchone():
                return {"saved":False}
            self.event(key,"work_bubble",text,json.loads(worker["data"])["task"],source="Astra")
            return {"saved":True}
        if op == "observed" and p.get("path"):
            # A local change notification can never establish the identity of the author.
            path = Path(clean(p["path"], 32768, True))
            self.event("@observer", "file", f"Change detected · {path.name}",
                       details=str(path), source="local file watcher")
            return {"session": self.session}
        if op in ("register", "update", "log", "complete", "fail", "disconnect", "heartbeat"):
            answer=self.save(op,p)
            if op=="register":
                key = answer["id"]
                worker = json.loads(self.agent(key)["data"])
                row = self.sql("SELECT custom FROM identities WHERE id=?", (key,)).fetchone()
                custom = json.loads(row[0]) if row else {}
                personality = personas.guidance(worker, custom, self.settings)
                answer.update(rapport.brief(self, worker["name"], personality))
                answer["team_board"] = self.team_guidance(worker.get("parent") or "")
            return answer
        if op == "send":
            return self.send(p)
        if op == "typing":
            key = identifier(p.get("id"))
            mid = bounded_int(p.get("reply"), 9223372036854775807)
            row = self.agent(key)
            if row["status"] not in ACTIVE:
                raise ValueError("Only an active participant can report typing.")
            board = p.get("board", False)
            if not isinstance(board, bool):
                raise ValueError("board must be true or false.")
            delivered = self.sql("""SELECT m.id,m.sender,m.time FROM messages m
                                    JOIN deliveries d ON d.message=m.id
                                    WHERE m.session=? AND m.id=? AND d.target=?""",
                                 (self.session, mid, key)).fetchone()
            if not delivered or (not board and delivered["sender"] != USER):
                raise ValueError("Typing must refer to a user message delivered to this worker.")
            data = json.loads(row["data"])
            signal = dict(typing_reply=mid, typing_until=self.now + TYPING_SECONDS)
            if board:
                signal["typing_board"] = self.typing_board(key, delivered)
            clear_typing(data)
            data.update(signal)
            self.sql("UPDATE agents SET data=?,seen=? WHERE session=? AND id=?",
                     (encode(data),self.now,self.session,key))
            self.changed = True
            return dict(id=key, session=self.session, **signal)
        if op == "composing":
            # No draft content, history or agent heartbeat. One expiring user signal per session.
            recipients = p.get("targets", [])
            if not isinstance(recipients, list) or len(recipients)>1000:
                raise ValueError("Choose the message recipients.")
            for key in recipients:
                self.agent(identifier(key))
            self.put("composing:"+self.session, {"targets":recipients,"until":self.now+30})
            return {"count":len(recipients)}
        if op == "manage":
            return self.send(dict(p, sender=USER), clean(p.get("action"), 80, True))
        if op in ("inbox", "ack"):
            key = identifier(p.get("id"))
            row = self.agent(key)
            if row["status"] in ACTIVE and self.now - row["seen"] > 5:
                self.save("heartbeat", {"id": key})
            if op == "ack":
                return self.acknowledge(key, message_number(p.get("message")))
            profile = self.sql("SELECT custom FROM identities WHERE id=?", (key,)).fetchone()
            custom = json.loads(profile[0]) if profile else {}
            worker = json.loads(row["data"])
            personality = personas.guidance(worker, custom, self.settings)
            signal = self.get("composing:"+self.session,{})
            composing = signal.get("until",0) if key in signal.get("targets",[]) else 0
            return {"session": self.session, "id": key, "status": row["status"],
                    **({"user_composing_until":composing} if composing>self.now else {}),
                    "displayStatus": display_status(worker, row["status"]),
                    "messages": self.messages(target=key, limit=100),
                    "preferences": custom,
                    "personality": personality,
                    **rapport.brief(self, worker["name"], personality)}
        raise ValueError("Unknown operation. Run python bridge.py --help for options.")


