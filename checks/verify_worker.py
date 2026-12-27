"""Check a temporary copy of the source CLI, or use --packaged after build.ps1."""
import sys
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "support" / "AstraBridge.exe"


def require(condition, label):
    if not condition:
        raise RuntimeError(label)


class Worker:
    def __init__(self, root):
        folder = root / "tools"
        folder.mkdir()
        if "--packaged" in sys.argv:
            self.exe = folder / PACKAGE.name
            shutil.copy2(PACKAGE, self.exe)
            self.prefix = [str(self.exe)]
        else:
            self.exe = folder / "astra_bridge.py"
            shutil.copy2(ROOT / self.exe.name, self.exe)
            (folder / "app").mkdir()
            for module in (ROOT / "app").glob("*.py"):
                shutil.copy2(module, folder / "app" / module.name)
            self.prefix = [sys.executable, "-I", "-B", str(self.exe)]
        # The frozen worker locates data by executable path, not ASTRA_DB.
        self.env = {k: os.environ[k] for k in ("SystemRoot", "WINDIR", "SystemDrive")
                    if k in os.environ}
        self.env.update(TEMP=str(root), TMP=str(root), TMPDIR=str(root))
        self.calls = 0

    def call(self, op, session=None, *, reject=False, **data):
        command = [*self.prefix, op]
        if session:
            command.extend(["--session", session])
        else:
            require(op == "sessions" and self.calls == 0, "Missing test session pin")
        command.append("--stdin")
        self.calls += 1
        result = subprocess.run(
            command, cwd=self.exe.parent, env=self.env, timeout=40, capture_output=True,
            input=json.dumps(data, ensure_ascii=False).encode("utf-8"),
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        label = f"Step {self.calls}, {op}"
        expected = 2 if reject else 0
        require(result.returncode == expected,
                f"{label} returned exit {result.returncode}, expected {expected}")
        try:
            obj = json.loads(result.stderr if reject else result.stdout)
        except (ValueError, UnicodeError) as exc:
            raise RuntimeError(f"{label} did not return one UTF-8 JSON response") from exc
        require(isinstance(obj, dict) and bool(obj.get("error")) == reject,
                f"{label} returned an unexpected response")
        return obj


def verify(root):
    worker = Worker(root)
    call = worker.call
    first = call("sessions")
    home = root if "--packaged" in sys.argv else root / "tools" / "AstraWorkData"
    db = home / "data" / "astra.sqlite3"
    require(db.is_file() and db.resolve().is_relative_to(root),
            "Worker did not create its isolated database")
    session = first["session"]
    require(re.fullmatch("[0-9a-f]{32}", session) and
            [s["id"] for s in first["sessions"]] == [session], "Expected a fresh test session")

    lead = call("work", session, name="Test coordinator", task="First review")["id"]
    peer = call("work", session, name="Test reviewer", task="Check receipts", parent=lead)["id"]
    other = call("create", session, project="Disposable", name="Other session")["session"]
    require(session != other, "Session creation reused the previous session")
    # Register the same ID in the selected session so a failed cross-session
    # acknowledgement proves isolation, not a missing participant.
    call("register", other, id=peer, name="Test reviewer", task="Unrelated review", status="working")
    body = "Astra \u2014 first line\nA \u00a3 sign, a quoted \"word\" and a planet \U0001fa90"
    first_post = call("send", session, targets=[peer, lead, peer], group=True, text=body)
    mid = first_post["id"]
    require(first_post["session"] == session and first_post["targets"] == [peer, lead],
            "Pinned send or recipient order failed")
    call("ack", other, id=peer, message=mid, reject=True)
    call("ack", session, id=peer, message=mid + 0.5, reject=True)
    receipt = call("ack", session, id=lead, message=mid)
    require(call("ack", session, id=lead, message=mid) == receipt, "Receipt changed on retry")
    incoming = call("inbox", session, id=peer)["messages"]
    require(len(incoming) == 1 and incoming[0]["text"] == body and incoming[0]["group"],
            "Multiline Unicode or group delivery changed")
    require(incoming[0]["receipts"] == {lead: receipt["time"]} and incoming[0]["acked"] == [lead],
            "A receipt was attributed to the wrong recipient")
    print("PASS UTF-8 --stdin, pinned routing, per-recipient receipts and invalid acknowledgements", flush=True)

    reply = call("send", session, sender=peer, targets=["@user", lead], group=True,
                 reply=mid, text="First run reply")["id"]
    call("complete", session, id=lead, text="First review complete")
    call("register", session, id=lead, task="Second review", status="working")
    direct = call("send", session, sender=lead, text="Second run direct message")["id"]
    require(call("read", session, id=lead, ids=[direct, reply])["count"] == 1,
            "Reading a direct chat changed the group receipt")
    snap = call("snapshot", session)
    boards = snap["boards"]
    require([b["title"] for b in boards] == ["First review", "Second review"] and
            boards[0]["ended"] is not None and boards[1]["ended"] is None and
            boards[0]["id"] != boards[1]["id"], "Reused coordinator merged two runs")
    history = snap["messages"]
    require([m["id"] for m in history] == [mid, reply, direct] and history[1]["reply"] == mid,
            "Message history or reply link changed")
    require([m["board"] for m in history] == [boards[i]["id"] for i in (0, 0, 1)],
            "A message was relabelled during a new assignment")
    require(history[1]["acked"] == [] and history[2]["acked"] == ["@user"],
            "The group or direct receipt is incorrect")
    isolated = call("snapshot", other)
    require(isolated["messages"] == [] and len(isolated["boards"]) == 1,
            "A different session inherited test traffic or history")
    require(call("sessions", session)["session"] == other,
            "A pinned operation unexpectedly switched the selected session")
    print("PASS board history, replies, scoped reads and unchanged session selection", flush=True)
    return worker.calls


if __name__ == "__main__":
    if "--packaged" in sys.argv:
        require(PACKAGE.is_file(), "Run .\\build.ps1 -Worker before verifying the packaged worker")
    with tempfile.TemporaryDirectory(prefix="Astra worker test ", dir=ROOT) as folder:
        count = verify(Path(folder))
    print(f"PASS {count} isolated CLI calls. Temporary files removed.")
