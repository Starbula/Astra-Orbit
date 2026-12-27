"""Check optional presentation guidance using only disposable data."""
from contextlib import closing
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import storage
import personas
import rapport


class PersonaTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for context in (patch.object(storage, "ROOT", Path(tmp.name).resolve()),
                        patch.dict(os.environ, ASTRA_DB="test.sqlite")):
            context.start()
            self.addCleanup(context.stop)
        self.session = storage.dispatch("sessions")["session"]

    def call(self, op, **fields):
        return storage.dispatch(op, {"session":self.session, "id":"a", **fields})

    def style(self):
        inbox = self.call("inbox")
        snapshot = self.call("snapshot")["agents"][0]
        self.assertEqual(snapshot["personality"], inbox["personality"])
        self.assertEqual(snapshot["custom"], inbox["preferences"])
        return inbox["personality"]

    def test_registered_names_and_role_changes(self):
        for name, word in [("Bridge","symptom"),("Verification","evidence"),
                           ("Interface","visual"),("Astra","coordinator")]:
            self.call("register",name=name,role="Developer",status="working")
            self.assertIn(word, self.style())
        self.call("register",name="Bee",role="QA reviewer")
        self.assertIn("evidence", self.style())
        self.call("update",role="UI designer")
        self.assertIn("visual", self.style())
        with closing(storage.database()) as db:
            self.assertEqual(json.loads(db.execute("SELECT data FROM agents").fetchone()[0])["personality"],"")
            self.assertIsNone(db.execute("SELECT 1 FROM kv WHERE key='settings'").fetchone())

    def test_user_override_and_temporary_disable(self):
        self.call("register",name="Bridge",personality="Short answers",status="working")
        self.assertEqual(self.style(),"Short answers")
        self.call("customize",custom={"personality":"Kind and casual","name":"Astra"})
        self.assertEqual(self.style(),"Kind and casual")
        self.call("settings",settings={"personality":False})
        self.assertEqual(self.style(),"")
        self.assertEqual(self.call("pulse")["personality"],"")
        self.call("settings",settings={"personality":True})
        self.assertEqual(self.style(),"Kind and casual")
        self.call("customize",custom={"personality":""})
        self.assertEqual(self.style(),"Short answers")
        self.call("update",personality="")
        self.assertIn("symptom",self.style())

    def test_work_and_pulse_keep_preferences_separate(self):
        worker = storage.dispatch("work",{"session":self.session,"task":"Review"})
        self.assertIn("warm coordinator",worker["personality"])
        self.assertEqual(worker["preferences"],{})
        self.assertEqual(self.call("pulse",id=worker["id"])["personality"],worker["personality"])

    def test_distinct_examples_at_every_level(self):
        samples=set()
        for name in ("Astra","Bridge","Verification","Interface","Research","Development","Other"):
            voice=personas.guidance({"name":name},{},{})
            for score in (-90,-25,0,20,55,90):
                info=rapport.describe(dict(rapport.base(name),score=score), voice)
                guidance=info["guidance"]
                self.assertIn("care, accuracy and permissions",guidance)
                sample=guidance.split("Example only",1)[1]
                self.assertNotIn(sample,samples)
                samples.add(sample)

    def test_guidance_matches_worker_and_profile_without_saving_custom_text(self):
        answer=self.call("register",name="Bridge",status="working")
        self.assertIn("symptom",answer["tone_guidance"])
        self.assertEqual(answer["tone_guidance"], self.call("inbox")["tone_guidance"])
        self.call("customize",custom={"personality":"Use brief nautical metaphors"})
        self.call("send",targets=["a"],text="Thank you")
        voice=self.call("pulse")["rapport"]["guidance"]
        self.assertIn("nautical",voice)
        self.assertNotIn("symptom",voice)
        self.assertEqual(voice,self.call("snapshot")["agents"][0]["rapport"]["guidance"])
        self.call("settings",settings={"personality":False})
        self.assertNotIn("nautical",self.call("inbox")["rapport"]["guidance"])
        self.call("settings",settings={"personality":True,"rapportEnabled":False})
        paused=self.call("inbox")
        self.assertIn("nautical",paused["personality"])
        self.assertNotIn("rapport",paused)
        self.assertNotIn("tone_guidance",paused)
