"""Isolated long-term style memory tests. No worker registrations in the user store."""
from pathlib import Path
import sys
import os
import json
import tempfile
import unittest
from datetime import datetime, timedelta
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import storage
import rapport

class RapportTests(unittest.TestCase):
    def test_clear_encouragement(self):
        for text in ("You've got this!", "you got this", "I believe in you", "I couldn't have done it without you"):
            self.assertEqual(rapport.classify(text), "care")
        self.assertIsNone(rapport.classify('Example: "you got this"'))
    def setUp(self):
        root=tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.dir=Path(root.name).resolve()
        for env in [patch.object(storage,'ROOT',self.dir),patch.dict(os.environ,ASTRA_DB='data/astra.sqlite3')]:
            env.start()
            self.addCleanup(env.stop)
        self.worker=storage.dispatch('work',{'name':'Verification','task':'Check feedback'})
        self.sid=self.worker['session']
        self.wid=self.worker['id']

    def call(self,op,**p):
        return storage.dispatch(op,dict(session=self.sid,**p))

    def gesture(self, name):
        return self.call("gesture", id=self.wid, gesture=name)

    def on_day(self, offset):
        # Local calendar dates, including the spring daylight saving change.
        stamp = datetime(2027,3,1,12) + timedelta(days=offset)
        return patch("storage.time.time", return_value=stamp.timestamp())

    def seed_positive(self, score=12):
        with self.on_day(0):
            self.call("register",id=self.wid,status="working")
            initial = dict(rapport.base("Verification"),score=score-2)
            with patch.object(rapport,"base",return_value=initial):
                self.call("reset_rapport",id=self.wid)
            self.call("send",targets=[self.wid],text="Thanks")

    def score(self):
        return self.call("snapshot")["agents"][0]["rapport"]["score"]

    def test_rapport_decay_revisions_inbox_and_mirror_agree(self):
        self.seed_positive()
        with self.on_day(40):
            before = self.call("snapshot")
            self.assertEqual(self.score(),12)
            self.assertEqual(self.call("inbox",id=self.wid)["rapport"]["level"],"Friendly")
        with self.on_day(41):
            after = self.call("snapshot",revision=before["revision"])
            r = after["agents"][0]["rapport"]
            self.assertEqual((r["score"], r["days"], r["kind"]), (11,1,1))
            self.assertEqual(self.call("inbox",id=self.wid)["rapport"]["level"],"Getting acquainted")
            self.assertTrue(self.call("snapshot",revision=after["revision"])["unchanged"])
            self.assertEqual(self.score(),11)
            mirror = json.loads((self.dir/"data"/"rapport.json").read_text("utf8"))
            self.assertEqual(mirror["workers"]["verification"],r)
        with self.on_day(46):
            self.assertEqual(self.score(),6)
        with self.on_day(160):
            self.assertEqual(self.score(),0)
            self.call("send",targets=[self.wid],text="You are useless")
            self.assertEqual(self.score(),-3)
        with self.on_day(500):
            self.assertEqual(self.score(),-3)

    def test_rapport_decay_resets_after_positive_feedback_only(self):
        self.seed_positive()
        with self.on_day(39):
            self.call("send",targets=[self.wid],text="You are stupid")
            self.assertEqual(self.score(),9)
        with self.on_day(44):
            self.assertEqual(self.score(),5)
            self.call("send",targets=[self.wid],text="Take care")
            self.assertEqual(self.score(),7)
        with self.on_day(84):
            self.assertEqual(self.score(),7)
        with self.on_day(85):
            self.assertEqual(self.score(),6)

    def test_rapport_decay_old_profile_and_inbox_first(self):
        with self.on_day(0) as clock:
            old = dict(rapport.base("Verification"), score=13, days=1, kind=1,
                       last_signal="thanks",updated=clock.return_value)
            self.assertNotIn("decay_after",old)
            with patch.object(rapport,"base",return_value=old):
                self.call("reset_rapport",id=self.wid)
        with self.on_day(42):
            inbox = self.call("inbox",id=self.wid)
            self.assertEqual(inbox["rapport"]["level"],"Getting acquainted")
            mirror = json.loads((self.dir/"data"/"rapport.json").read_text("utf8"))
            saved = mirror["workers"]["verification"]
            self.assertEqual(saved["score"],11)
            self.assertEqual(saved["updated"],old["updated"])
            self.assertEqual(self.score(),11)
            self.assertEqual(self.score(),11)
        # Earlier releases can still submit positive text using their existing fields.
        with self.on_day(60) as clock:
            legacy_update = dict(saved, updated=clock.return_value, last_signal="care")
            record = {k:v for k,v in legacy_update.items() if k not in ("summary","guidance","level")}
            self.assertTrue(rapport.age(record,rapport.local_day(clock.return_value)+40))
            self.assertEqual(record["score"],11)
            self.assertTrue(rapport.age(record,rapport.local_day(clock.return_value)+41))
            self.assertEqual(record["score"],10)

    def test_rapport_decay_frozen_during_pause(self):
        self.seed_positive()
        with self.on_day(28):
            self.call("settings",settings={"rapportEnabled":False})
        with self.on_day(70):
            self.call("send",targets=[self.wid],text="Thanks!")
            self.assertNotIn("rapport",self.call("inbox",id=self.wid))
        with self.on_day(128):
            self.call("settings",settings={"rapportEnabled":True})
            self.assertEqual(self.score(),12)
        with self.on_day(140):
            self.assertEqual(self.score(),12)
        with self.on_day(141):
            self.assertEqual(self.score(),11)

    def test_rapport_decay_at_limit_and_counted_gestures_reset_clock(self):
        self.seed_positive(100)
        with self.on_day(35):
            self.call("register",id=self.wid,status="working")
            self.assertFalse(self.gesture("hug")["counted"])
        with self.on_day(75):
            self.assertEqual(self.score(),100)
        with self.on_day(78):
            self.call("register",id=self.wid,status="working")
            self.assertTrue(self.gesture("pat")["counted"])
            self.assertEqual(self.score(),98)
        with self.on_day(118):
            self.assertEqual(self.score(),98)
        with self.on_day(119):
            self.assertEqual(self.score(),97)

    def test_menu_and_summary_share_the_same_gesture_limits(self):
        effects = rapport.gesture_effects()
        self.assertEqual(list(effects.values()).count(1), 8)
        self.assertEqual(list(effects.values()).count(-1), 8)
        for kind, delta in effects.items():
            with self.subTest(kind=kind):
                self.call("reset_rapport", id=self.wid)
                self.assertTrue(self.gesture(kind)["counted"])
                same_direction = "pat" if delta > 0 else "zap"
                self.assertFalse(self.gesture(same_direction)["counted"])
                entry = self.call("snapshot")["agents"][0]["rapport"]
                self.assertEqual(entry["score"], delta)
                self.assertIn("1 " + rapport.GESTURES[kind], entry["summary"])
                self.assertTrue(entry["summary"].endswith(rapport.GESTURES[kind] + "."))

    def test_irregular_gesture_plurals(self):
        for kind, plural in rapport._PLURALS.items():
            with self.subTest(kind=kind):
                record = dict(rapport.base("Test"), days=2, gestures={kind: 2}, last_signal="care")
                self.assertIn("2 " + plural, rapport.describe(record)["summary"])

    def test_gestures_are_bounded_and_separate_from_messages(self):
        before = self.call("snapshot")
        yes = {"counted":True, "paused":False}
        no = {"counted":False, "paused":False}
        self.assertEqual(self.gesture("pat"), yes)
        self.assertEqual(self.gesture("highfive"), no)
        self.assertEqual(self.gesture("pat"), no)
        self.assertEqual(self.call("snapshot")["agents"][0]["rapport"]["score"], 1)
        self.assertEqual(self.gesture("poke"), yes)
        self.assertEqual(self.gesture("poke"), no)
        after = self.call("snapshot")
        self.assertEqual(before["messages"], after["messages"])
        self.assertEqual(before["events"], after["events"])
        self.assertEqual(before["agents"][0]["seen"], after["agents"][0]["seen"])
        r = after["agents"][0]["rapport"]
        self.assertEqual((r["score"], r["kind"], r["care"], r["harsh"]), (0,0,0,0))
        self.assertIn("1 gentle pat", r["summary"])
        self.assertIn("1 eye poke", r["summary"])
        for label in ("insult", "harsh", "appreciation", "high five"):
            self.assertNotIn(label, r["summary"])
        self.assertEqual(self.call("inbox",id=self.wid)["rapport"]["summary"], r["summary"])

    def test_daily_gesture_limits_follow_registered_name_and_reset(self):
        self.assertTrue(self.gesture("highfive")["counted"])
        self.assertIn("1 high five", self.call("inbox",id=self.wid)["rapport"]["summary"])
        other=self.call("work", name="Other", task="Second worker")
        self.assertTrue(self.call("gesture",id=other["id"],gesture="pat")["counted"])
        same=self.call("work", name=" VERIFICATION ", task="Second run")
        self.assertFalse(self.call("gesture",id=same["id"],gesture="pat")["counted"])
        stamp = self.call("snapshot")["agents"][0]["seen"]
        with patch("storage.time.time", return_value=stamp+86400):
            self.call("register",id=self.wid,status="working")
            self.assertTrue(self.gesture("highfive")["counted"])
            info = self.call("snapshot")["agents"]
            r = next(a["rapport"] for a in info if a["id"] == self.wid)
            self.assertEqual((r["score"], r["days"]), (2,2))
            self.assertIn("2 high fives",r["summary"])
            self.call("reset_rapport", id=self.wid)
            self.assertNotIn("rapport", self.call("inbox",id=self.wid))
            self.assertTrue(self.gesture("pat")["counted"])

    def test_gestures_require_active_current_session_and_respect_pause(self):
        self.call("settings",settings={"rapportEnabled":False})
        self.assertEqual(self.gesture("poke"), {"counted":False,"paused":True})
        self.call("settings",settings={"rapportEnabled":True})
        self.assertNotIn("rapport",self.call("inbox",id=self.wid))
        for bad in (None, {}, "wave", ["pat"]):
            with self.assertRaises(ValueError):
                self.gesture(bad)
        with self.assertRaises(ValueError):
            storage.dispatch("gesture",dict(id=self.wid,gesture="pat"))
        self.call("create", project="Demo", name="Other session")
        with self.assertRaises(ValueError):
            self.gesture("pat")
        self.call("switch")
        self.call("complete", id=self.wid)
        with self.assertRaises(ValueError):
            self.gesture("pat")
        self.call("archive")
        with self.assertRaises(ValueError):
            self.gesture("poke")

    def test_gestures_share_daily_score_limits_with_text_and_old_readers(self):
        self.call("send",targets=[self.wid],text="Thanks")
        self.call("send",targets=[self.wid],text="Great work")
        self.assertFalse(self.gesture("pat")["counted"])
        self.assertTrue(self.gesture("poke")["counted"])
        r = self.call("snapshot")["agents"][0]["rapport"]
        self.assertEqual(r["score"],3)
        self.assertIn(r["last_signal"],{"care","thanks","harsh"})
        self.assertIn("2 expressions of appreciation",r["summary"])
        self.assertIn("eye poke",r["summary"])
        # Earlier clients only update last_signal and updated on new feedback.
        legacy = dict(r, last_signal="thanks", updated=r["updated"]+1)
        self.assertTrue(rapport.describe(legacy)["summary"].endswith("appreciation."))
        self.call("send",targets=[self.wid],text="No rush")
        r = self.call("snapshot")["agents"][0]["rapport"]
        self.assertTrue(r["summary"].endswith("consideration."))
        self.assertIn("1 eye poke",r["summary"])

    def test_gestures_can_move_away_from_a_saturated_score(self):
        for start, text, blocked, allowed in [(99,"Thanks","pat","poke"),
                                              (-99,"You are stupid","poke","pat")]:
            with self.subTest(start=start):
                seed = dict(rapport.base("Verification"), score=start)
                with patch.object(rapport,"base",return_value=seed):
                    self.call("reset_rapport", id=self.wid)
                self.call("send",targets=[self.wid],text=text)
                self.assertFalse(self.gesture(blocked)["counted"])
                self.assertTrue(self.gesture(allowed)["counted"])
                self.assertEqual(self.call("snapshot")["agents"][0]["rapport"]["score"],start)

    def test_hugs_and_static_shocks_share_the_existing_two_limits(self):
        self.assertTrue(self.gesture("hug")["counted"])
        self.assertIn("a hug.", self.call("inbox",id=self.wid)["rapport"]["summary"])
        self.assertFalse(self.gesture("pat")["counted"])
        self.assertFalse(self.gesture("highfive")["counted"])
        self.assertEqual(self.call("snapshot")["agents"][0]["rapport"]["score"],1)
        self.assertTrue(self.gesture("zap")["counted"])
        self.assertFalse(self.gesture("poke")["counted"])
        snap = self.call("snapshot")
        info = snap["agents"][0]["rapport"]
        self.assertIn("1 hug", info["summary"])
        self.assertIn("1 static shock", info["summary"])
        self.assertTrue(info["summary"].endswith("a static shock."))
        self.assertEqual((info["score"], info["kind"], info["harsh"]), (0,0,0))
        self.assertEqual(snap["messages"], [])
        self.call("reset_rapport", id=self.wid)
        self.assertTrue(self.gesture("poke")["counted"])
        self.assertTrue(self.gesture("highfive")["counted"])
        self.assertFalse(self.gesture("zap")["counted"])
        self.assertFalse(self.gesture("hug")["counted"])
    def test_six_styles_preserve_thresholds_and_follow_preferences(self):
        styles = set()
        for low,high,level in [(-100,-65,"Distant"),(-64,-20,"Guarded"),
                               (-19,11,"Getting acquainted"),(12,39,"Friendly"),
                               (40,79,"Warm"),(80,100,"Very fond")]:
            marker="Private display name"
            record=rapport.evolve(rapport.base(marker),"thanks",1700000000)
            outputs=[rapport.describe(dict(record,score=n)) for n in (low,high)]
            self.assertEqual([o["level"] for o in outputs],[level,level])
            self.assertEqual([o["score"] for o in outputs],[low,high])
            self.assertEqual(outputs[0]["guidance"],outputs[1]["guidance"])
            guidance=outputs[0]["guidance"]
            self.assertNotIn(marker,guidance)
            self.assertIn("preferences",guidance)
            self.assertIn("Example",guidance)
            styles.add(guidance.split("Example")[0])
        self.assertEqual(len(styles),6)

    def test_fresh_and_reset_workers_keep_personality_without_feedback_history(self):
        neutral=rapport.describe(rapport.base("Anonymous"),self.worker["personality"])["guidance"]
        self.assertIn("verdict",neutral)
        for reply in (self.worker,self.call("inbox",id=self.wid)):
            self.assertNotIn("rapport",reply)
            self.assertEqual(reply["tone_guidance"],neutral)
        self.call("send",targets=[self.wid],text="Thanks for checking my private draft")
        informed=self.call("inbox",id=self.wid)
        self.assertIn("rapport",informed)
        self.assertNotIn("tone_guidance",informed)
        self.call("reset_rapport",id=self.wid)
        reset=self.call("inbox",id=self.wid)
        self.assertNotIn("rapport",reset)
        self.assertEqual(reset["tone_guidance"],neutral)
        self.call("settings",settings={"rapportEnabled":False})
        paused=self.call("inbox",id=self.wid)
        self.assertNotIn("rapport",paused)
        self.assertNotIn("tone_guidance",paused)

    def test_only_explicit_signals(self):
        for line in ['THANK YOU','Great work','I appreciate your help','are you okay?', 'please take your time']:
            self.assertIn(rapport.classify(line),['care','thanks'])
        for line in ['please fix it', 'I dislike this layout','I hate this bug','bad choice','you are not stupid','thanks for nothing',
                     'translate "you are useless"', 'what if I say you are stupid', 'you are great but you are useless', '']:
            self.assertIsNone(rapport.classify(line))
        self.assertEqual(rapport.classify('you are useless'),'harsh')
        self.assertIsNone(rapport.classify('Thanks',True))
        self.assertEqual(rapport.classify('Thanks everyone!',True),'thanks')
    def test_long_term_and_repair(self):
        stamp=1700000000
        profile=rapport.base('V')
        for _ in range(90):
            profile=rapport.evolve(profile,'thanks',stamp)
        self.assertEqual(profile['score'],4)
        self.assertEqual(profile['days'],1)
        for day in range(1,20):
            for _ in range(2):profile=rapport.evolve(profile,'care',stamp+86400*day)
        self.assertEqual(rapport.describe(profile)['level'],'Very fond')
        for day in range(20,80):
            profile=rapport.evolve(profile,'harsh',stamp+86400*day)
        self.assertEqual(rapport.describe(profile)['level'],'Distant')
        for day in range(80,140):
            profile=rapport.evolve(profile,'thanks',stamp+86400*day)
        self.assertEqual(rapport.describe(profile)['level'],'Friendly')
    def test_different_workers_sessions_and_no_transcript(self):
        other=self.call('work',name='Bridge',task='Test')
        marker='Thanks for checking my purple umbrella'
        self.call('send',targets=[self.wid],text=marker)
        self.call('send',sender=other['id'],targets=[self.wid],text='you are useless')
        self.assertNotIn('rapport',self.call('inbox',id=other['id']))
        agent=self.call('inbox',id=self.wid)
        self.assertEqual(list(agent['rapport']),['level','summary','guidance'])
        self.assertNotIn(marker,json.dumps(agent['rapport']))
        self.assertIn('1 expression',agent['rapport']['summary'])
        mirror=self.dir/'data'/'rapport.json'
        raw=mirror.read_text('utf8')
        self.assertNotIn(marker,raw)
        self.assertEqual(list(json.loads(raw)['workers']['verification'])[-1],'guidance')
        s=self.call('create',name='Later',project='Test')['session']
        worker=storage.dispatch('work',dict(session=s,name=' verification ',task='Another day'))
        self.assertEqual(worker['rapport'],agent['rapport'])
        self.call('reset_rapport',id=self.wid)
        self.assertNotIn('rapport',storage.dispatch('inbox',dict(session=s,id=worker['id'])))
    def test_pause_and_reset(self):
        self.call('send',targets=[self.wid],text='Great job')
        self.call('settings',settings={'rapportEnabled':False})
        self.call('send',targets=[self.wid],text='you are useless')
        self.assertNotIn('rapport',self.call('inbox',id=self.wid))
        self.call('settings',settings={'rapportEnabled':True})
        r=self.call('snapshot')['agents'][0]['rapport']
        self.assertEqual((r['kind'],r['harsh']),(1,0))
        self.call('reset_rapport',id=self.wid)
        self.assertEqual(self.call('snapshot')['agents'][0]['rapport']['score'],0)

