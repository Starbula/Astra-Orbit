"""Validate public summaries and task signals in a fresh, isolated session."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import storage
from bridge import arguments, mcp_tool


class SignalTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for context in (patch.object(storage, "ROOT", Path(tmp.name).resolve()),
                        patch.dict(os.environ, ASTRA_DB="isolated.sqlite")):
            context.start()
            self.addCleanup(context.stop)
        worker = storage.dispatch("work", dict(task="Check the interface"))
        self.ids = {k: worker[k] for k in ("id", "session")}

    def call(self, op, **fields):
        return storage.dispatch(op, dict(self.ids, **fields))

    def profile(self):
        return self.call("snapshot")["agents"][0]

    def test_farewell(self):
        self.call("composing",targets=[self.ids["id"]])
        self.assertGreater(self.call("inbox")["user_composing_until"],0)
        self.assertNotIn("user_composing_until", self.call("snapshot"))
        self.call("composing",targets=[])
        self.assertNotIn("user_composing_until",self.call("inbox"))
        self.call("complete",text="Finished")
        self.call("send",targets=[self.ids["id"]],text="Goodbye")
        self.assertEqual(self.profile()["status"],"completed")
        self.call("register",status="working",task="Next assignment")
        self.assertEqual(self.call("inbox")["messages"][0]["text"],"Goodbye")

    def test_displayed_bubble_retained_without_contact_or_duplicates(self):
        a=self.profile()
        bubble=dict(started=a["started"],text="Checking the desktop view")
        self.assertTrue(self.call("bubble_shown",**bubble)["saved"])
        self.assertFalse(self.call("bubble_shown",**bubble)["saved"])
        snap=self.call("snapshot")
        self.assertEqual([e["text"] for e in snap["bubbleHistory"]],[bubble["text"]])
        self.assertEqual(a["seen"],snap["agents"][0]["seen"])
        self.assertEqual(a["activity"],snap["agents"][0]["activity"])

    def test_pulse_public_fields(self):
        fields = dict(conditions="Local test", confidence="Two checks remain", helps="A repeatable case",
                      difficulties="Small windows", improvements="Use shorter labels")
        args = arguments(["--public-summary", "Checking small windows.", "--mood", "determined",
                          "--reason", "I can reproduce the layout bug."])
        self.call("pulse", type="test", text="Layout check", details="Only for the feed", **fields, **args)
        a = self.profile()
        for k, v in dict(fields, **args).items():
            self.assertEqual(a[k], v)
        self.assertEqual(a["activity"], "Layout check")
        event = self.call("events")["events"][-1]
        self.assertEqual(event["type"], "test")
        self.assertEqual(event["time"], a["public_summary_at"])
        self.assertEqual(event["details"], "Only for the feed")

    def test_explanation_survives_completion(self):
        self.call("pulse", text="Checking a fix", mood="relieved",reason="The last build passed.")
        self.call("inbox")
        self.call("complete", text="Done")
        self.call("register", status="working",task="New task")
        rows=[r for r in self.call("events")["events"] if r["type"]=="expression"]
        self.assertEqual([r["text"] for r in rows],["Relieved · The last build passed."])
        self.assertEqual(rows[0]["task"],"Check the interface")

    def test_summary_changes_only_on_explicit_reports(self):
        self.call("update", public_summary="Check 1")
        stamp = self.profile()["public_summary_at"]
        with patch("storage.time.time", return_value=stamp+20):
            self.call("inbox")
            self.call("pulse", public_summary="Check 1")
            self.assertEqual(self.profile()["public_summary_at"], stamp)
            self.call("pulse", public_summary="Check 2")
            self.assertGreater(self.profile()["public_summary_at"], stamp)
            self.call("update", public_summary="")
            self.assertEqual(self.profile()["public_summary_at"], 0)
        self.call("send", targets=[self.ids["id"]], text="Private chat")
        self.call("pulse", text="Activity only", details="Output only")
        self.assertEqual(self.profile()["public_summary"], "")

    def test_alias_states_and_stale_content(self):
        self.call("pulse", status="blocked", need="Missing input", public_summary="Awaiting an input.")
        self.call("pulse", text="Still waiting")
        a = self.profile()
        self.assertEqual((a["status"], a["displayStatus"]), ("waiting","blocked"))
        self.assertTrue(a["attention"])
        self.call("update", status="waiting")
        self.assertEqual(self.profile()["displayStatus"], "waiting")
        self.assertFalse(self.profile()["attention"])
        self.call("pulse", status="working", public_summary="Back to work")
        self.call("update", status="interrupted", reason="User stopped the task.")
        a = self.profile()
        self.assertEqual((a["status"], a["displayStatus"]), ("disconnected","interrupted"))
        self.assertEqual(a["public_summary_at"], 0)
        self.assertFalse(a["inferred"])
        with self.assertRaises(ValueError):
            self.call("pulse")
        self.call("register", status="working")
        self.assertEqual(self.profile()["displayStatus"],"working")

    def test_timeout_is_inferred_not_interruption(self):
        a = self.call("update", status="blocked", public_summary="Waiting")
        with patch("storage.time.time", return_value=a["seen"]+storage.TIMEOUT+1):
            expired=self.profile()
            self.assertEqual(expired["displayStatus"], "disconnected")
            self.assertEqual(expired["public_summary"], "")
            self.assertTrue(expired["inferred"])
            self.call("pulse", text="Resumed")
            self.assertEqual(self.profile()["displayStatus"], "working")

    def test_signal_validation_rollback(self):
        before=self.call("snapshot")
        for fields in (dict(mood="patient"), dict(mood="nonsense", reason="Invalid"),
                       dict(public_summary="x"*241), dict(public_summary=["no"]),
                       dict(conditions={"unexpected":True}), dict(severity=[])):
            with self.assertRaises(ValueError):
                self.call("pulse", text="This must roll back", **fields)
            self.assertEqual(self.call("snapshot"), before)

    def test_moods_with_mcp(self):
        for mood in ("relaxed","determined","bored","disappointed","patient","neutral"):
            mcp_tool(dict(op="pulse",data=dict(mood=mood,reason="Explicit report"),**self.ids))
            self.assertEqual(self.profile()["mood"],mood)
        self.call("complete", text="Done")
        self.assertEqual(self.profile()["mood"], "")
        self.assertEqual(self.profile()["displayStatus"], "completed")

    def test_new_activity_or_reassignment_clears_old_report(self):
        for op in ("log", "pulse", "update"):
            self.call("update",public_summary="First step")
            self.call(op, **({"activity":"Second step"} if op=="update" else {"text":"Second step"}))
            self.assertFalse(self.profile()["public_summary"])
        self.call("pulse", public_summary="Old task", mood="patient", reason="Awaiting results",
                  confidence="Testing", difficulties="No report yet", blockers=["Build"])
        self.call("update", task="New task")
        a=self.profile()
        for field in ("public_summary","mood","confidence","difficulties","blockers"):
            self.assertFalse(a[field])

    def test_legacy_status_does_not_resurrect_blocked_worker(self):
        self.call("update",status="blocked")
        from contextlib import closing
        with closing(storage.database()) as db:
            db.execute("UPDATE agents SET status='working'")
        self.assertEqual(self.call("roster")["agents"][0]["displayStatus"],"working")
        self.assertEqual(self.call("inbox")["displayStatus"],"working")
        self.call("update", role="Reviewer")
        self.assertEqual(self.profile()["status"], "working")

    def test_mood_is_optional_even_on_timeout_or_completion(self):
        self.assertEqual(self.profile()["mood"], "")
        for status in ("blocked", "waiting", "paused", "working", "idle"):
            self.call("update", status=status)
            self.assertEqual(self.profile()["mood"], "")
        before = self.call("update", mood="curious", reason="Checking compatibility.")
        with patch("storage.time.time", return_value=before["seen"]+storage.TIMEOUT+1):
            record = self.profile()
            self.assertTrue(record["inferred"])
            self.assertEqual((record["mood"], record["reason"]), ("", ""))
            self.call("pulse", text="Reconnected")
            self.assertEqual(self.profile()["mood"], "")
            self.call("complete", text="Verified")
            record = self.profile()
            self.assertEqual((record["mood"],record["reason"],record["activity"]), ("","","Verified"))

    def test_clear_mood_preserves_activity_and_no_legacy_inference(self):
        self.call("pulse", text="Testing", mood="patient", reason="Waiting for a build.")
        self.call("update", mood="")
        a = self.profile()
        self.assertEqual((a["mood"],a["reason"],a["activity"]), ("","","Testing"))
        self.call("disconnect", text="Offline")
        import json
        from contextlib import closing
        with closing(storage.database()) as db:
            row = json.loads(db.execute("SELECT data FROM agents").fetchone()[0])
            row.update(inferred=True,mood="resting",reason="No contact for three minutes.")
            db.execute("UPDATE agents SET data=?", (json.dumps(row),))
        self.assertEqual((self.profile()["mood"],self.profile()["reason"]), ("",""))

    def test_typing_requires_delivery_and_expires_without_receipt(self):
        msg = self.call("send", targets=[self.ids["id"]], text="Any update?")
        peer = storage.dispatch("work",dict(task="Review"))
        peer_id = peer["id"]
        with self.assertRaises(ValueError):
            storage.dispatch("typing",dict(session=self.ids["session"],id=peer_id,reply=msg["id"]))
        peer_msg = self.call("send",sender=peer_id,targets=[self.ids["id"]],text="Peer note")
        with self.assertRaises(ValueError):
            self.call("typing",reply=peer_msg["id"])
        t = self.call("typing",reply=msg["id"])
        before = self.call("snapshot")
        self.assertEqual(before["agents"][0]["typing_reply"],msg["id"])
        self.assertEqual(before["messages"][0]["acked"],[])
        self.assertEqual(t["typing_until"], before["agents"][0]["seen"] + 25)
        with patch("storage.time.time",return_value=t["typing_until"]+1):
            snap = self.call("snapshot",revision=before["revision"])
            self.assertFalse(snap["agents"][0]["typing_until"])
        self.call("typing",reply=msg["id"])
        self.call("send",sender=self.ids["id"],text="Checked.",reply=msg["id"])
        self.assertFalse(self.profile()["typing_reply"])
        msg = self.call("send",targets=[self.ids["id"]], text="Finished?")
        self.call("typing",reply=msg["id"])
        self.call("complete", text="Finished.")
        self.assertFalse(self.profile()["typing_until"])

    def test_peer_typing_is_explicit_and_scoped_to_a_received_current_post(self):
        lead=self.ids["id"]
        self.call("register",id="peer",name="Review",parent=lead,status="working")
        post=self.call("send",sender="peer",targets=[lead],text="Ready?")["id"]
        direct=self.call("send",targets=[lead],text="Private")["id"]
        for data in (dict(reply=post),dict(reply=post,board="yes"),dict(reply=direct,board=True),
                     dict(id="peer",reply=post,board=True)):
            with self.assertRaises(ValueError):
                self.call("typing",**data)
        flag=arguments(["--board","true","--reply",str(post)])
        self.assertEqual(flag,{"board":True,"reply":post})
        first=self.call("typing",**flag)
        self.assertEqual(first["typing_board"],self.profile()["board"])
        self.assertEqual(self.call("snapshot")["messages"][0]["acked"],[])
        self.call("send",sender=lead,targets=["peer"],text="Separate question.")
        self.call("send",sender=lead,reply=direct,text="I received it.")
        self.assertEqual(self.profile()["typing_reply"],post)
        self.call("send",sender=lead,targets=["peer"],reply=post,text="Ready.")
        self.assertFalse(self.profile()["typing_reply"])
        self.assertNotIn("typing_board",self.profile())
        self.call("complete",text="First board finished.")
        self.call("register",name="Astra",task="New board",status="working")
        self.call("register",id="peer",parent=lead,status="working")
        with self.assertRaises(ValueError):
            self.call("typing",**flag)

    def test_peer_typing_cross_board_rejection_expiry_and_reassignment(self):
        lead=self.ids["id"]
        self.call("register",id="other",name="Research",status="working")
        post=self.call("send",sender="other",targets=[lead],text="A note")["id"]
        with self.assertRaises(ValueError):
            self.call("typing",board=True,reply=post)
        self.call("register",id="peer",name="Review",parent=lead,status="working")
        msg=self.call("send",sender=lead,targets=["peer"],text="A task")["id"]
        params=dict(id="peer",board=True,reply=msg)
        def writer():
            return next(a for a in self.call("snapshot")["agents"] if a["id"]=="peer")
        signal=self.call("typing",**params)
        with patch("storage.time.time",return_value=signal["typing_until"]):
            self.assertNotIn("typing_board",writer())
            self.assertFalse(writer()["typing_until"])
        self.call("typing",**params)
        self.call("update",id="peer",parent="other")
        self.assertFalse(writer()["typing_reply"])

    def test_group_typing_survives_peer_send_but_not_disconnection(self):
        peer_id = storage.dispatch("work", dict(task="Review"))["id"]
        mid = self.call("send", targets=[self.ids["id"],peer_id], text="Can you check?")["id"]
        self.call("ack",message=mid)
        self.call("typing",reply=mid)
        self.call("send",sender=self.ids["id"],targets=[peer_id],text="Checking the group request.")
        self.assertEqual(self.profile()["typing_reply"],mid)
        self.call("disconnect",text="Stopping")
        self.assertFalse(self.profile()["typing_until"])
        with self.assertRaises(ValueError):
            self.call("typing",reply=mid)

    def test_user_group_priority_precedes_batch_limit_only_in_worker_inbox(self):
        peer = storage.dispatch("work", dict(task="Review"))["id"]
        worker = self.ids["id"]
        direct = self.call("send", targets=[worker], text="Direct")["id"]
        peer_group = self.call("send", sender=peer, targets=[worker], group=True, text="Peer")["id"]
        for _ in range(99):
            self.call("send", targets=[worker], text="Earlier direct")
        group1 = self.call("send", targets=[peer,worker], text="First group")["id"]
        group2 = self.call("send", targets=[worker], group=True, text="Second group")["id"]
        for op in ("inbox","pulse"):
            entries = self.call(op)["messages"]
            self.assertEqual(len(entries),100)
            self.assertEqual([m["id"] for m in entries[:4]], [group1,group2,direct,peer_group])
            self.assertEqual(entries[0]["targets"],[peer,worker])
            self.assertEqual(entries[0]["acked"],[])
        history = self.call("snapshot")["messages"]
        self.assertEqual([m["id"] for m in history[-2:]], [group1,group2])
        self.call("ack",message=group1)
        self.assertEqual(self.call("inbox")["messages"][0]["id"],group2)
