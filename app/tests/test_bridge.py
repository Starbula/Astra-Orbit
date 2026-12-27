"""Storage/protocol invariants in disposable databases, separate from live acceptance."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import sqlite3
from contextlib import closing
import subprocess
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from bridge import dispatch, mcp_response
from storage import TIMEOUT, USER


class StorageTests(TestCase):
    def setUp(self):
        work = ROOT / "work"
        work.mkdir(exist_ok=True)
        self.tmp = TemporaryDirectory(dir=work)
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "test.sqlite3"
        env = patch.dict(os.environ, ASTRA_DB=str(self.path))
        env.start()
        self.addCleanup(env.stop)
        self.session = dispatch("sessions")["session"]

    def agent(self, key="a", **kw):
        return dispatch("register", dict(id=key, name=key, **kw))

    def test_no_fixtures(self):
        snap = dispatch("snapshot")
        for key in ("agents", "events", "messages"):
            self.assertFalse(snap[key])
        self.assertTrue(dispatch("snapshot", {"revision": snap["revision"]})["unchanged"])

    def test_unacked_is_retrievable_and_per_recipient(self):
        for key in ("a", "b", "c"):
            self.agent(key)
        mid = dispatch("send", {"targets": ["a", "b"], "text": "payload"})["id"]
        for _ in range(2):
            self.assertEqual(dispatch("inbox", {"id": "a"})["messages"][0]["id"], mid)
        self.assertFalse(dispatch("inbox", {"id": "c"})["messages"])
        with self.assertRaises(ValueError):
            dispatch("ack", {"id": "c", "message": mid})
        receipt = dispatch("ack", {"id": "a", "message": mid})
        self.assertEqual(dispatch("ack", {"id": "a", "message": mid}), receipt)
        self.assertFalse(dispatch("inbox", {"id": "a"})["messages"])
        msg = dispatch("inbox", {"id": "b"})["messages"][0]
        self.assertEqual(msg["acked"], ["a"])
        self.assertTrue(msg["group"])
        self.assertEqual(dispatch("snapshot")["messages"][0]["receipts"]["a"], receipt["time"])

    def test_cards_and_acknowledgement(self):
        self.agent()
        mid = dispatch("send", {"sender": "a", "text": "payload", "choices": [
            {"label": "x", "color": "#fff000"}, {"label": "y", "before": "a", "after": "b"}],
            "attachments": [{"name": "test.txt", "path": "test.txt"}]})["id"]
        snap = dispatch("snapshot")
        self.assertTrue(snap["agents"][0]["attention"])
        self.assertEqual(snap["agents"][0]["unread"], 1)
        self.assertFalse(dispatch("read", {"id": "a", "through": mid - 1})["count"])
        self.assertEqual(dispatch("read", {"id": "a", "through": mid})["count"], 1)
        self.assertEqual(dispatch("outbox", {"id": "a"})["messages"][0]["acked"], [USER])
        with self.assertRaises(ValueError):
            dispatch("send", {"targets": ["a"], "reply": mid, "choice": "z"})
        dispatch("send", {"targets": ["a"], "reply": mid, "choice": "x"})
        self.assertEqual(dispatch("inbox", {"id": "a"})["messages"][0]["choice"], "x")
        dispatch("send", {"sender": "a", "text": "sample", "group": True})
        self.assertEqual(dispatch("snapshot")["unread"], 1)
        self.assertEqual(dispatch("read", {"id": "@swarm"})["count"], 1)
        self.assertEqual(dispatch("snapshot")["unread"], 0)

    def test_mood_management_and_logs(self):
        self.agent(status="working", task="unit-test", capabilities=["pause"])
        with self.assertRaises(ValueError):
            dispatch("update", {"id": "a", "mood": "focused"})
        dispatch("update", {"id": "a", "mood": "focused", "reason": "unit-test"})
        with self.assertRaises(ValueError):
            dispatch("manage", {"targets": ["a"], "action": "stop"})
        dispatch("manage", {"targets": ["a"], "action": "pause"})
        self.assertEqual(dispatch("inbox", {"id": "a"})["messages"][0]["action"], "pause")
        self.assertEqual(dispatch("snapshot")["agents"][0]["status"], "working")
        dispatch("log", {"id": "a", "type": "unit", "text": "unit-test", "details": "details"})
        self.assertEqual(dispatch("events")["events"][-1]["details"], "details")
        dispatch("complete", {"id": "a"})
        snap = dispatch("snapshot")
        self.assertEqual(snap["agents"][0]["status"], "completed")
        self.assertEqual(snap["agents"][0]["completed"], ["unit-test"])
        with self.assertRaises(ValueError):
            dispatch("heartbeat", {"id": "a"})

    def test_disconnect_and_reconnect(self):
        self.agent()
        dispatch("customize", {"id": "a", "custom": {"name": "one", "color": "#aa00ff"}})
        dispatch("customize", {"id": "a", "custom": {"name": "two"}})
        stamp = dispatch("heartbeat", {"id": "a"})["seen"]
        with patch("storage.time.time", return_value=stamp + TIMEOUT + 1):
            snap = dispatch("snapshot")
            self.assertEqual(snap["agents"][0]["status"], "disconnected")
            self.assertTrue(snap["agents"][0]["inferred"])
            self.assertEqual(snap["events"][-1]["source"], "inferred")
        self.agent()
        a = dispatch("snapshot")["agents"][0]
        self.assertEqual(a["status"], "idle")
        self.assertEqual(a["custom"], {"name": "two", "color": "#aa00ff"})

    def test_project_isolation_and_retention(self):
        self.agent()
        with self.assertRaises(ValueError):
            dispatch("archive", {"session": self.session})
        dispatch("disconnect", {"id": "a"})
        dispatch("archive", {"session": self.session})
        with self.assertRaises(ValueError):
            self.agent()
        new = dispatch("create", {"project": "p", "name": "x", "slots": 4})
        self.assertFalse(dispatch("snapshot")["agents"])
        dispatch("switch", {"session": self.session})
        self.assertEqual(dispatch("snapshot")["agents"][0]["id"], "a")
        dispatch("switch", new)
        dispatch("settings", {"settings": {"retention": 10}})
        import time
        with patch("storage.time.time", return_value=time.time() + 11 * 86400):
            self.assertEqual(len(dispatch("sessions")["sessions"]), 1)
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM agents").fetchone()[0], 0)

    def test_simultaneous_writers(self):
        def write(i):
            self.agent(str(i))
            return dispatch("send", {"sender": str(i), "text": str(i)})["id"]

        with ThreadPoolExecutor(max_workers=8) as pool:
            ids = list(pool.map(write, range(40)))
        self.assertEqual(len(set(ids)), 40)
        snap = dispatch("snapshot")
        self.assertEqual(len(snap["agents"]), 40)
        self.assertEqual({m["sender"] for m in snap["messages"]}, set(map(str, range(40))))

    def test_peer_handoff_and_collaboration_event(self):
        self.agent("a", task="handoff", collaborators=["b"])
        self.agent("b", parent="a")
        self.agent("c")
        mid = dispatch("send", {"sender": "a", "targets": ["b", "b"], "text": "payload"})["id"]
        snap = dispatch("snapshot")
        self.assertFalse(snap["unread"])
        self.assertFalse(any(a["unread"] for a in snap["agents"]))
        edges = [e for e in snap["events"] if e["type"] == "collaboration"]
        self.assertEqual(len(edges), 1)
        self.assertEqual((edges[0]["agent"], edges[0]["task"]), ("a", "handoff"))
        self.assertIn("a → b", edges[0]["details"])
        self.assertFalse(dispatch("inbox", {"id": "c"})["messages"])
        received = dispatch("inbox", {"id": "b"})["messages"]
        self.assertEqual(received[0]["sender"], "a")
        self.assertEqual(received[0]["targets"], ["b"])
        self.assertFalse(received[0]["group"])
        dispatch("ack", {"id": "b", "message": mid})
        dispatch("send", {"sender": "b", "targets": ["a"], "text": "result", "reply": mid})
        self.assertEqual(dispatch("inbox", {"id": "a"})["messages"][0]["reply"], mid)
        self.assertEqual(dispatch("outbox", {"id": "a"})["messages"][0]["acked"], ["b"])
        self.assertEqual(dispatch("events")["events"][-1]["agent"], "b")

    def test_decision_retries_are_idempotent_across_writers(self):
        self.agent("a")
        self.agent("b")
        card = dispatch("send", {"sender": "a", "targets": [USER, "b"],
                                 "choices": [{"label": "x"}, {"label": "y"}]})["id"]
        reply = {"targets": ["a"], "reply": card, "choice": "x", "group": True}
        with ThreadPoolExecutor(max_workers=4) as pool:
            receipts = list(pool.map(lambda _: dispatch("send", reply), range(10)))
        self.assertEqual(len({r["id"] for r in receipts}), 1)
        self.assertEqual(sum(bool(r.get("duplicate")) for r in receipts), 9)
        with self.assertRaises(ValueError):
            dispatch("send", dict(reply, choice="y"))
        self.assertEqual(len(dispatch("inbox", {"id": "a"})["messages"]), 1)
        dispatch("send", dict(reply, sender="b", choice="y"))
        self.assertEqual(len(dispatch("inbox", {"id": "a"})["messages"]), 2)
        self.assertEqual(len(dispatch("snapshot")["messages"]), 3)

    def test_invalid_commands_and_cross_recipient_replies_leave_no_writes(self):
        self.agent("a")
        self.agent("b")
        card = dispatch("send", {"sender": "a", "choices": [{"label": "x"}]})["id"]
        before = dispatch("snapshot")
        for op, params in [
            ("shell", {"command": "arbitrary text"}),
            ("send", {"sender": "a", "targets": ["a"], "text": "test"}),
            ("send", {"sender": "a", "targets": ["b", "unknown"], "text": "test"}),
            ("send", {"sender": "b", "targets": ["a"], "reply": card, "choice": "x"}),
            ("send", {"targets": ["a", "b"], "reply": card, "choice": "x"}),
            ("send", {"sender": "a", "choices": [{"label": "x"}, {"label": "x"}]}),
            ("send", {"sender": "a", "choices": [{"label": "x", "color": "rgba()"}]}),
            ("send", {"sender": "a", "text": "x", "group": "yes"}),
            ("manage", {"targets": ["a", "b"], "action": "unsupported"}),
            ("update", {"id": "b", "status": "invented"}),
            ("ack", {"id": "b", "message": card}),
            ("archive", {"archived": "yes"}),
            ("settings", {"settings": {"retention": -1}}),
        ]:
            with self.subTest(op=op, params=params), self.assertRaises(ValueError):
                dispatch(op, params)
        self.assertEqual(dispatch("snapshot"), before)

    def test_process_persistence_and_unicode(self):
        def cli(*args, stdin=""):
            return json.loads(subprocess.check_output(
                [sys.executable, str(ROOT / "bridge.py"), *args],
                input=stdin, encoding="utf-8", cwd=ROOT))

        key = cli("register", "--name", "β")["id"]
        mid = cli("send", "--stdin", stdin=json.dumps(
            {"sender": key, "text": "🌙\n\n🪐"}, ensure_ascii=False))["id"]
        snap = cli("snapshot")
        self.assertEqual(snap["agents"][0]["name"], "β")
        self.assertEqual(snap["messages"][0]["text"], "🌙\n\n🪐")
        self.assertEqual(snap["messages"][0]["id"], mid)
        token = cli("send", "--stdin", stdin=json.dumps({"targets": [key], "text": "test"}))
        self.assertEqual(cli("inbox", "--id", key)["messages"][0]["id"], token["id"])
        cli("ack", "--id", key, "--message", str(token["id"]))
        self.assertFalse(cli("inbox", "--id", key)["messages"])
        self.assertEqual(cli("snapshot")["messages"][-1]["acked"], [key])
        self.assertEqual(cli("roster")["agents"][0]["id"], key)

    def test_mcp_stdio_and_permissions(self):
        def request(i, method, **params):
            return {"jsonrpc": "2.0", "id": i, "method": method, "params": params}

        calls = [request(1, "initialize", protocolVersion="2025-06-18"),
                 {"jsonrpc": "2.0", "method": "notifications/initialized"},
                 request(2, "tools/list"),
                 request(3, "tools/call", name="astra", arguments={"op": "sessions"}),
                 request(4, "tools/call", name="astra", arguments={
                     "op": "register", "session": self.session, "data": {"name": "mcp-test"}})]
        output = subprocess.check_output([sys.executable, str(ROOT / "bridge.py"), "mcp"],
                                         input="".join(json.dumps(q) + "\n" for q in calls),
                                         encoding="utf-8", cwd=ROOT)
        responses = [json.loads(line) for line in output.splitlines()]
        self.assertEqual([r["id"] for r in responses], [1, 2, 3, 4])
        self.assertFalse(responses[-1]["result"]["isError"])
        self.assertEqual(dispatch("snapshot")["agents"][0]["name"], "mcp-test")
        denied = mcp_response(request(5, "tools/call", name="astra", arguments={"op": "settings"}))
        self.assertTrue(denied["result"]["isError"])


if __name__ == "__main__":
    main()



