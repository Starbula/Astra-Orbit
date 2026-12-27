"""Shared Qt fixture for the standalone dashboard checks.

Each check runs in a fresh process. The app uses its real host and storage
code, with every write (including diagnostic logs) under a temporary root.
"""
import json
import os
from pathlib import Path
import sys
import tempfile
from time import monotonic

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "app"))
os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
os.environ.pop("ASTRA_DB", None)
os.environ.pop("ASTRA_WAIT", None)

import main
import storage
from PySide6.QtCore import QEventLoop, QTimer, Qt
from PySide6.QtWidgets import QApplication

temp = tempfile.TemporaryDirectory(prefix="astra-verify-")
main.configure_home(Path(temp.name))
app = QApplication.instance() or QApplication([])
app.setQuitOnLastWindowClosed(False)
sid = storage.dispatch("sessions")["session"]
view = None


def d(op, **kwargs):
    return storage.dispatch(op, dict(session=sid, **kwargs))


def delay(ms):
    """Allow the event queue to advance (for input, animations and expiry)."""
    loop = QEventLoop()
    QTimer.singleShot(ms, loop.quit)
    loop.exec()


def js(body):
    """Evaluate a local test expression and surface JS errors as test failures."""
    loop = QEventLoop()
    results = []
    timeout = QTimer()
    timeout.setSingleShot(True)
    timeout.timeout.connect(loop.quit)

    def receive(value):
        results.append(value)
        loop.quit()

    source = (
        "(()=>{try{return JSON.stringify({value:(()=>{" + body + "\n})()})}"
        "catch(e){return JSON.stringify({error:e.stack||String(e)})}})()"
    )
    view.page().runJavaScript(source, receive)
    timeout.start(16000)
    loop.exec()
    timeout.stop()
    if not results or not results[0]:
        raise AssertionError("No result from the dashboard for " + body[:100])
    packet = json.loads(results[0])
    if "error" in packet:
        raise AssertionError(packet["error"])
    return packet.get("value")


def wait_for(expression, timeout=8):
    deadline = monotonic() + timeout
    while monotonic() < deadline:
        if js("return (" + expression + ")"):
            return
        delay(35)
    raise AssertionError("Dashboard timed out waiting for " + expression)


def start():
    global view
    view = main.Astra(False)
    view.setAttribute(Qt.WA_DontShowOnScreen, True)
    view.resize(1440, 810)
    view.show()
    wait_for("typeof state !== 'undefined' && state && state.session === " + json.dumps(sid))
    return view


def sync():
    """Wait for the requested snapshot instead of guessing the database latency."""
    js("window.__refreshed=false; refresh(true).then(()=>window.__refreshed=true)")
    wait_for("window.__refreshed")
    assert not js("return offline"), "Dashboard lost its local database"
    delay(45)


def join(task):
    d("register", id="primary", name="Coordinator", status="working", task=task)


def post(number):
    for i in range(number):
        d("send", sender="@user", group=True, targets=["primary"], text=f"Group update {i}")


def end():
    d("complete", id="primary", text="Test assignment finished")


def shutdown():
    if view is not None:
        view.close()
        delay(150)
    temp.cleanup()
