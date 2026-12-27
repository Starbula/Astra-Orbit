"""A team board follows one coordinator assignment in one local session."""
from contextlib import closing
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import storage


class BoardTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for context in (patch.object(storage, "ROOT", Path(tmp.name).resolve()),
                        patch.dict(os.environ, ASTRA_DB="boards.sqlite")):
            context.start()
            self.addCleanup(context.stop)
        self.session = storage.dispatch("sessions")["session"]

    def call(self, op, **fields):
        return storage.dispatch(op, dict(session=self.session, **fields))

    def join(self, key, task, parent=""):
        return self.call("register", id=key, name=key, task=task, parent=parent, status="working")

    def post(self, sender, *targets):
        return self.call("send", sender=sender, targets=list(targets), text="Note")

    def test_handoff_guidance_targets_real_parent_without_posting_as_the_worker(self):
        root = self.join("root", "Assemble a trailer")
        worker = self.join("worker", "Check the cut", "root")
        peer = self.call("work", name="Review", parent="root", task="Check the board")
        self.assertIn("Team board", root["team_board"]["guidance"])
        for response in (worker, peer):
            self.assertEqual(response["team_board"]["parent"], "root")
            self.assertIn("reply", response["team_board"]["guidance"])
        self.assertEqual(self.call("inbox", id="root")["messages"], [])

    def test_team_posts_deliver_and_read_only_in_active_run(self):
        self.join("lead","Review")
        self.join("writer","Write","lead")
        self.join("reviewer","Review","lead")
        self.join("outsider","Another project")
        self.post("@user","lead")
        private = self.post("lead","@user")
        item = self.call("post",id="writer",text="Draft ready")
        self.assertEqual(set(item["targets"]), {"lead","reviewer"})
        answer = self.call("post",id="lead",text="Looks good",reply=item["id"])
        direct = self.post("writer","reviewer")
        self.join("late","Check the draft","lead")
        posts = self.call("board",id="late")["messages"]
        self.assertEqual([p["id"] for p in posts],[item["id"],answer["id"],direct["id"]])
        self.assertEqual(posts[1]["reply"],item["id"])
        self.assertEqual(posts[0]["sender_name"],"writer")
        self.assertEqual(self.call("board",id="outsider")["messages"],[])
        self.assertEqual(self.call("board",id="lead",after=answer["id"])["messages"][0]["id"], direct["id"])
        self.assertEqual(self.call("inbox",id="outsider")["messages"],[])
        with self.assertRaises(ValueError):
            self.call("post",id="lead",targets=["@user"],text="Mixed scope")
        with self.assertRaises(ValueError):
            self.call("post",id="outsider",text="No peers")
        with self.assertRaises(ValueError):
            self.call("post",id="late",reply=private["id"],text="Should stay private")
        self.call("post",id="late",reply=item["id"],text="I can check that too.")
        self.call("complete",id="writer")
        with self.assertRaises(ValueError):
            self.call("board",id="writer")

    def test_completed_run_is_distinct_even_for_repeated_id_task_and_time(self):
        # Two quick transactions can have identical wall-clock times on Windows.
        with patch("storage.time.time", return_value=1900000000):
            self.join("root", "Check the chat")
            self.join("worker", "Review", "root")
            self.post("worker", "root")
            self.call("complete", id="worker")
            self.call("complete", id="root")
            self.join("root", "Check the chat")
            self.join("worker", "Second review", "root")
            self.post("root", "worker")
            snap = self.call("snapshot")
        first, second = snap["boards"]
        self.assertNotEqual(first["id"], second["id"])
        self.assertEqual(first["ended"], 1900000000)
        self.assertIsNone(second["ended"])
        self.assertEqual([m["board"] for m in snap["messages"]], [first["id"], second["id"]])
        self.assertEqual({a["board"] for a in snap["agents"]}, {second["id"]})

    def test_parallel_teams_and_worker_changing_parent(self):
        self.join("a", "One")
        self.join("b", "Two")
        self.join("w", "Read", "a")
        self.join("w2", "Assist", "w")
        self.post("w2", "w")
        self.post("@user", "a", "w")
        self.call("complete", id="w")
        self.join("w", "Write", "b")
        self.post("w", "b")
        self.post("a", "w2")
        self.post("b", "@user")
        self.call("update", id="w", parent="a")
        self.post("w", "a")
        snap = self.call("snapshot")
        first, second = snap["boards"]
        self.assertEqual([(b["root"], b["title"]) for b in snap["boards"]], [("a","One"), ("b","Two")])
        x, y = first["id"], second["id"]
        self.assertEqual([m["board"] for m in snap["messages"]], [x,x,y,x,y,x])
        self.assertEqual(next(a["board"] for a in snap["agents"] if a["id"] == "w"), x)

    def test_recovery_and_worker_reuse_do_not_split_a_run(self):
        self.join("a", "First")
        self.join("w", "One", "a")
        self.call("complete", id="w")
        self.join("w", "Two", "a")
        self.call("disconnect", id="a")
        ended = self.call("snapshot")["boards"][0]
        self.assertIsNotNone(ended["ended"])
        self.join("a", "First")
        self.post("w", "a")
        with closing(storage.database()) as db:
            db.execute("UPDATE agents SET seen=0 WHERE id='a'")
        self.call("pulse", id="a", text="Back after timeout.")
        self.post("a", "w")
        snap = self.call("snapshot")
        self.assertEqual([b["id"] for b in snap["boards"]], [ended["id"]])
        self.assertIsNone(snap["boards"][0]["ended"])
        self.assertEqual({m["board"] for m in snap["messages"]}, {ended["id"]})
        self.call("disconnect", id="a")
        self.join("a", "A different job")
        self.assertEqual(len(self.call("snapshot")["boards"]), 2)

    def test_old_session_survives_limited_activity_window(self):
        self.join("a", "Older work")
        self.join("w", "Check", "a")
        self.post("w", "a")
        self.call("complete", id="a")
        with closing(storage.database()) as db:
            # Prior versions did not record the parent on each registration.
            db.execute("UPDATE events SET details='' WHERE type='registered'")
            db.executemany("""INSERT INTO events(session,agent,type,severity,text,time,task,details,source)
                              VALUES (?,'a','test','info','OK',1,'','','bridge')""",
                           [(self.session,)] * 505)
        self.join("a", "New work")
        old = self.call("snapshot")
        self.assertEqual(len(old["events"]), 500)
        self.assertEqual([b["title"] for b in old["boards"]], ["Older work", "New work"])
        self.assertEqual(old["messages"][0]["board"], old["boards"][0]["id"])
        self.session = self.call("create", project="Project", name="Elsewhere")["session"]
        self.assertEqual(self.call("snapshot")["boards"], [])
        self.join("a", "Other session")
        other = self.call("snapshot")
        self.assertEqual([b["title"] for b in other["boards"]], ["Other session"])
        self.assertEqual(other["messages"], [])
        self.assertNotEqual(old["boards"][0]["id"], other["boards"][0]["id"])

    def test_terminal_pulse_marks_an_end(self):
        self.join("a", "Run one")
        self.call("pulse", id="a", status="completed", text="Done")
        self.join("a", "Run two")
        self.call("fail", id="a", text="Stopped")
        self.join("a", "Run two")
        first, second, third = self.call("snapshot")["boards"]
        self.assertIsNotNone(first["ended"])
        self.assertIsNotNone(second["ended"])
        self.assertIsNone(third["ended"])

    def test_worker_registering_again_while_still_connected(self):
        self.join("a", "Run one")
        self.join("w", "Help", "a")
        self.post("w", "a")
        self.call("complete", id="a")
        self.join("a", "Run two")
        self.join("w", "Help", "a")
        self.post("w", "a")
        snap = self.call("snapshot")
        self.assertEqual([m["board"] for m in snap["messages"]], [b["id"] for b in snap["boards"]])
