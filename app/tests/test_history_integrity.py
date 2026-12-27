"""Boundary cases for long histories and reused participants in a disposable database."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import storage


class HistoryIntegrityTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for ctx in (patch.object(storage, "ROOT", Path(tmp.name).resolve()),
                    patch.dict(os.environ, ASTRA_DB="isolated.sqlite")):
            ctx.start()
            self.addCleanup(ctx.stop)
        self.sid = storage.dispatch("sessions")["session"]

    def call(self, op, **args):
        return storage.dispatch(op, dict(session=self.sid, **args))

    def join(self, key, task="Review"):
        return self.call("register", id=key, name=key, status="working", task=task)

    def test_malformed_receipt_numbers_never_acknowledge_other_messages(self):
        self.join("a")
        direct = self.call("send", sender="a", text="Direct")
        worker = self.call("send", targets=["a"], text="Question")
        for bad in ("unknown", True, -1, 1.5, 2 ** 80):
            with self.subTest(through=bad), self.assertRaises(ValueError):
                self.call("read", id="a", through=bad)
        for bad in (True, worker["id"] + 0.5, 2 ** 80):
            with self.subTest(ack=bad), self.assertRaises(ValueError):
                self.call("ack", id="a", message=bad)
        with self.assertRaises(ValueError):
            self.call("send", sender="a", text="Answer", reply=worker["id"]+0.5)
        with self.assertRaises(ValueError):
            self.call("read", id="a", ids=[direct["id"], 2 ** 80])
        self.assertEqual([m["acked"] for m in self.call("snapshot")["messages"]], [[],[]])
        self.assertEqual(self.call("ack", id="a", message=str(worker["id"]))["message"], worker["id"])

    def test_run_attribution_uses_recorded_post_even_if_system_clock_moves_back(self):
        with patch("storage.time.time",return_value=1900000090):
            self.join("a","First task")
            self.call("send",sender="a",text="First")
            self.call("complete",id="a")
        with patch("storage.time.time",return_value=1900000050):
            self.join("a","Second task")
            self.call("send",sender="a",text="Second")
            snap = self.call("snapshot")
        titles = {b["id"]:b["title"] for b in snap["boards"]}
        self.assertEqual([titles[m["board"]] for m in snap["messages"]],["First task","Second task"])

    def test_progress_labels_cannot_close_a_live_board_or_create_displayed_bubbles(self):
        self.join("a")
        self.call("log", id="a", type="completed", text="Part one complete")
        self.call("log", id="a", type="work_bubble", text="Log only")
        snap = self.call("snapshot")
        self.assertIsNone(snap["boards"][0]["ended"])
        self.assertEqual(snap["bubbleHistory"], [])
        report=dict(id="a", text="Log only", started=snap["agents"][0]["started"])
        self.assertTrue(self.call("bubble_shown", **report)["saved"])
        snap = self.call("snapshot")
        self.assertEqual(snap["bubbleHistory"][0]["board"],snap["boards"][0]["id"])
        self.call("complete",id="a")
        self.assertFalse(self.call("bubble_shown",**dict(report,text="Late bubble"))["saved"])

    def test_same_clock_time_does_not_merge_two_runs_bubble_history(self):
        with patch("storage.time.time",return_value=1900000000):
            for task in ("Read","Check"):
                self.join("a",task)
                report=dict(id="a", text="Checking", started=1900000000)
                self.assertTrue(self.call("bubble_shown", **report)["saved"])
                self.assertFalse(self.call("bubble_shown", **report)["saved"])
                self.call("complete",id="a")
            snap=self.call("snapshot")
        self.assertEqual([e["board"] for e in snap["bubbleHistory"]],[b["id"] for b in snap["boards"]])

    def test_redundant_settings_and_session_switch_do_not_dirty_the_snapshot(self):
        self.join("a")
        self.call("settings",settings={"messageSize":18})
        rev=self.call("snapshot")["revision"]
        self.call("switch")
        self.call("settings",settings={"messageSize":18})
        self.assertTrue(self.call("snapshot", revision=rev).get("unchanged"))

    def test_batch_limit_keeps_full_recipient_order_and_receipts(self):
        for key in ("a", "b", "c"):
            self.join(key)
        direct = [self.call("send",targets=["a"],text="Direct")["id"] for _ in range(101)]
        team = self.call("send",targets=["c","a","b"],text="Team")
        at = self.call("ack",id="b",message=team["id"])["time"]
        messages = self.call("inbox", id="a")["messages"]
        self.assertEqual([m["id"] for m in messages],[team["id"],*direct[:99]])
        self.assertEqual(messages[0]["targets"], ["c","a","b"])
        self.assertEqual(messages[0]["receipts"], {"b":at})
        self.assertEqual(self.call("inbox", id="c")["messages"], messages[:1])
        self.assertFalse(self.call("inbox", id="b")["messages"])

    def test_receipts_remain_scoped_when_worker_id_is_reused(self):
        self.join("a", "First")
        first = self.call("send", sender="a", text="First")["id"]
        self.call("complete",id="a")
        self.join("a", "Second")
        second = self.call("send", sender="a", text="Second")["id"]
        group = self.call("send",sender="a",group=True,text="Group")["id"]
        self.assertEqual(self.call("read",id="a",ids=[second,group])["count"],1)
        self.assertEqual(self.call("read",id="a",ids=[second])["count"],0)
        self.assertEqual(self.call("read",id="@swarm",ids=[first,group])["count"],1)
        self.assertEqual([m["acked"] for m in self.call("snapshot")["messages"]],
                         [[],["@user"],["@user"]])

    def test_roster_loads_rapport_once_for_all_workers(self):
        for i in range(15):
            self.join("a" + str(i))
        self.call("snapshot")
        original = storage.Store.get
        reads=[]
        def tracked(store, key, *args):
            if key == storage.rapport.KEY:
                reads.append(key)
            return original(store, key, *args)
        with patch.object(storage.Store, "get", tracked):
            self.assertEqual(len(self.call("snapshot")["agents"]),15)
        self.assertLessEqual(len(reads),2)
