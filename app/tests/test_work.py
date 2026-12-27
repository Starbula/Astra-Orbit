import os, sys, time, sqlite3, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import storage
from storage import dispatch as run

class WorkCheck(unittest.TestCase):
 def setUp(self):
    tmp=tempfile.TemporaryDirectory()
    self.addCleanup(tmp.cleanup)
    patcher=patch.object(storage,"ROOT",Path(tmp.name).resolve())
    patcher.start()
    self.addCleanup(patcher.stop)
    self.session=run("sessions")["session"]
 def start(self,**kw):
    return run("work",dict(task="Review the build",**kw))
 def ids(self,r):
    return dict(id=r["id"],session=r["session"])
 def test_new_chats_distinct(self):
    with ThreadPoolExecutor(max_workers=5) as pool:
        rows=list(pool.map(lambda _:self.start(),range(8)))
    self.assertEqual(len({r["id"] for r in rows}),8)
    self.assertEqual(len(run("roster")["agents"]),8)
    self.assertEqual(rows[0]['messages'],[])
    self.assertEqual(rows[0]['session'],self.session)
 def test_family_and_pinning(self):
    r=self.start()
    other=run("create",{"name":"B","project":"B"})["session"]
    self.assertEqual(other,self.start()["session"])
    c=self.start(name="Auditor",session=r["session"],parent=r["id"])
    self.assertEqual(run("roster",dict(session=self.session))["agents"][1]["parent"],r["id"])
    self.assertEqual(run("sessions")["session"],other)
    with self.assertRaises(ValueError): self.start(parent=r["id"],name="Auditor")
    with self.assertRaises(ValueError): run("pulse",dict(id=c["id"]))
    with self.assertRaises(ValueError): run("pulse",dict(session=other,id=c["id"]))
 def test_messages(self):
    r=self.start()
    target=self.ids(r)
    m=run("send",dict(targets=[r["id"]],text="Check the size."))
    polled=run("pulse",dict(**target,text="Checking file size"))
    self.assertEqual(polled["messages"][0]["id"],m["id"])
    self.assertEqual(run("inbox",target)["messages"][0]["text"],"Check the size.")
    run("ack",dict(**target,message=m["id"]))
    self.assertFalse(run("pulse",target)["messages"])
    run("complete",dict(**target,text="Verified"))
    with self.assertRaises(ValueError):run("pulse",target)
    self.assertEqual(run('snapshot')['agents'][0]['status'],'completed')
 def test_expiry(self):
    r=self.start()
    with closing(storage.database()) as db:db.execute('update agents set seen=seen-200')
    self.assertEqual(run('snapshot')['agents'][0]['status'],'disconnected')
    self.assertEqual(run("pulse",self.ids(r))["status"],"working")
    run('disconnect',self.ids(r))
    with self.assertRaises(ValueError): run("pulse",self.ids(r))
 def test_pause_and_archived(self):
    run("settings",{"settings":{"workReporting":False}})
    with self.assertRaises(ValueError): self.start()
    run("settings",{"settings":{"workReporting":True}})
    run('archive',dict(session=self.session))
    with self.assertRaises(ValueError): self.start(session=self.session)
    second=self.start()
    self.assertNotEqual(second['session'],self.session)
    self.assertEqual(run('sessions')['session'],second['session'])
 def test_no_impersonation(self):
    a=self.start()
    with self.assertRaises(ValueError): self.start(id=a['id'])
    with self.assertRaises(ValueError): self.start(parent=a['id'])
    with self.assertRaises(ValueError): run('work',{})
    self.assertEqual(len(run('roster')['agents']),1)
if __name__=='__main__': unittest.main()

