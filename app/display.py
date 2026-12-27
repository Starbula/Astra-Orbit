"""Choose the data folder and rendering backend before Qt creates a window."""
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3


def workspace(base, paired=None):
    """Only opt-in Work builds can open a previously provisioned folder."""
    if paired is not None:
        try:
            if (paired.is_dir() and paired.resolve() == paired
                    and (paired / "work-v1").read_bytes()[:64].strip() == b"Astra Work 1"):
                return paired
        except OSError:
            pass
    return base / "AstraWorkData"


def software_requested(home):
    # Read only the saved setting. Never create a database during display setup.
    db = home / "data" / "astra.sqlite3"
    if not db.is_file():
        return False
    try:
        with closing(sqlite3.connect(db.as_uri() + "?mode=ro", uri=True, timeout=0.2)) as con:
            row = con.execute("SELECT value FROM kv WHERE key='settings'").fetchone()
            settings = json.loads(row[0]) if row else {}
            return isinstance(settings, dict) and settings.get("softwareRendering") is True
    except (OSError, sqlite3.Error, TypeError, ValueError):
        return False


def choose_backend(home, force=False):
    """Only modify this process and its renderer children, never the PC."""
    if not force and not software_requested(home):
        return
    os.environ["QT_QUICK_BACKEND"] = "software"
    key = "QTWEBENGINE_CHROMIUM_FLAGS"
    flags = os.environ.get(key, "")
    if "--disable-gpu" not in flags.split():
        os.environ[key] = (flags + " --disable-gpu").strip()
