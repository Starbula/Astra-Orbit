"""Reconstruct team runs without altering messages or migrating old sessions."""

END = {"completed", "failed", "disconnected", "interrupted"}
POST = {"message", "collaboration", "decision", "request"}


def _initial_parents(sql, session, roster):
    # Before team links were recorded, registration had no parent metadata.
    # Recover the earliest known parent from subsequent team changes.
    parents = {key: a.get("parent", "") for key, a in roster.items()}
    rows = sql("""SELECT agent,substr(details,1,400) AS links FROM events
                  WHERE session=? AND source='bridge'
                  AND type IN ('registered','reconnected','parent') AND details LIKE 'Parent: %'
                  ORDER BY id DESC""", (session,))
    for row in rows:
        parents[row["agent"]] = row["links"].split("\nPrevious: ")[-1].removeprefix("Parent: ")
    return parents


def _history(sql, session):
    # Stream just the fields used for replay. Never load past chat text or
    # thousands of copies of the sender's task from collaboration events.
    return sql("""SELECT id,agent,type,time,source,
                  CASE WHEN type IN ('registered','reconnected','parent','assignment','completed',
                       'failed','disconnected','interrupted') THEN task END AS task,
                  CASE WHEN type IN ('registered','reconnected','parent') THEN substr(details,1,400)
                       WHEN type IN ('message','collaboration','decision','request') THEN substr(details,1,30)
                  END AS links
                  FROM events WHERE session=? AND type IN
                  ('registered','reconnected','parent','assignment','completed','failed',
                   'disconnected','interrupted','message','collaboration','decision','request','work_bubble')
                  ORDER BY id""", (session,))


def _recorded_message(row, by_id):
    # The bridge writes "Message <number>" in the same transaction as the
    # delivery. Agent-defined progress labels must not move a conversation.
    if row["source"] != "bridge" or not row["links"].startswith("Message "):
        return None
    number = row["links"][8:].partition(" ")[0]
    message = by_id.get(int(number)) if number.isdecimal() else None
    return message if message and message["sender"] == row["agent"] else None


def team_boards(sql, session, agents, messages, bubbles=()):
    """Annotate only snapshot copies. Worker inboxes and deliveries are unchanged."""
    roster = {a["id"]: a for a in agents}
    parents = _initial_parents(sql, session, roster)
    boards, membership, closed = [], {}, {}

    def join(key, task, stamp, event_id):
        parent = parents.get(key)
        board = membership.get(key)
        if parent and parent != key and parent in membership:
            if board and board["root"] == key and board["ended"] is None:
                board["ended"] = stamp
            membership[key] = membership[parent]
            return
        if board and board["root"] == key:
            reason, last_task = closed.get(key, ("", ""))
            if not reason or (reason in ("disconnected", "interrupted") and task == last_task):
                board["ended"] = None
                closed.pop(key, None)
                return
        board = dict(id=f"run-{event_id}", title=task or roster[key]["name"],
                     started=stamp, ended=None, root=key)
        boards.append(board)
        membership[key] = board
        closed.pop(key, None)

    def assign(message):
        # An outgoing handoff belongs to its sender's run. A user broadcast
        # spanning teams appears once, on the newest active recipient's board.
        board = membership.get(message["sender"])
        if not board:
            targets = [membership[t] for t in message["targets"] if t in membership]
            board = max(targets, key=lambda b:(b["ended"] is None,b["started"]), default=None)
        if board:
            message["board"] = board["id"]

    shown = {e["id"]:e for e in bubbles}
    by_id = {m["id"]: m for m in messages}
    posts = iter(messages)
    post = next(posts, None)
    for row in _history(sql, session):
        key, kind, stamp = row["agent"], row["type"], row["time"]
        # A timestamp is a fallback for old records missing the event link.
        # An exact link below always wins, including after a clock correction.
        while post and post["time"] < stamp:
            if "board" not in post:
                assign(post)
            post = next(posts, None)
        if kind == "work_bubble":
            bubble = shown.get(row["id"])
            board = membership.get(key)
            if bubble and board and row["source"] == "Astra" and board["ended"] is None:
                bubble["board"] = board["id"]
            continue
        if kind in POST:
            linked = _recorded_message(row, by_id)
            if linked:
                assign(linked)
            elif post and post["time"] == stamp and post["sender"] == key and row["source"] == "bridge":
                assign(post)
                linked = post
            if post and linked is post:
                post = next(posts, None)
            continue
        if key not in roster:
            continue
        if kind in ("registered", "reconnected", "parent") and row["source"] == "bridge":
            if (row["links"] or "").startswith("Parent: "):
                parents[key] = row["links"].split("\n")[0].removeprefix("Parent: ")
            join(key, row["task"], stamp, row["id"])
        elif key in membership and membership[key]["root"] == key:
            board = membership[key]
            if kind in END and row["source"] != "progress":
                board["ended"] = stamp
                closed[key] = (kind, row["task"])
            elif kind == "assignment" and board["title"] == roster[key]["name"]:
                board["title"] = row["task"]

    # Keep partial histories readable if an older client omitted a join or post.
    for key, agent in roster.items():
        if key not in membership:
            join(key, agent["task"], agent["started"], f"{session}-{key}")
        board = membership[key]
        agent["board"] = board["id"]
        if board["root"] == key:
            if agent["status"] not in END:
                board["ended"] = None
            elif board["ended"] is None:
                board["ended"] = agent["seen"]
    for message in messages:
        if "board" not in message:
            assign(message)
    return sorted(boards, key=lambda b: b["started"])
