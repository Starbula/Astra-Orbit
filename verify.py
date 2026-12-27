"""Run the regression checks with a disposable process per dashboard."""
import os
from pathlib import Path
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parent
CHECKS = (
    "chat_runs",
    "direct_quotes",
    "break_status",
    "peer_typing",
    "notifications",
    "refresh",
    "chat_races",
    "folders",
    "updates",
    "stream",
    "voice",
    "layout",
    "window",
    "rendering",
    "walking_controls",
    "solo_play",
    "distraction",
    "flares",
    "feedback",
    "exploration",
    "flybys",
    "reactions",
    "play",
    "gestures",
    "connections",
    "visits",
    "toys",
    "nature",
    "profiles",
    "departures",
    "stability",
    "replay",
    "avatar",
    "aftermath",
    "scenarios",
    "worker",
)


def run(label, *args):
    print(f"Checking {label}", flush=True)
    env = dict(os.environ, QT_QPA_PLATFORM="offscreen", PYTHONDONTWRITEBYTECODE="1", PYTHONIOENCODING="utf-8")
    env.pop("ASTRA_DB", None)
    env.pop("ASTRA_WAIT", None)
    subprocess.run([sys.executable, "-B", "-u", *args], cwd=ROOT,
                   env=env, timeout=180, check=True)
    print(f"Passed {label}", flush=True)


if __name__ == "__main__":
    start = time.monotonic()
    run("unit tests", "-m", "unittest", "discover", "-s", "app/tests")
    for name in CHECKS:
        run(name, f"checks/verify_{name}.py")
    print(f"All unit tests and {len(CHECKS)} integration suites passed in {time.monotonic()-start:.1f}s")
