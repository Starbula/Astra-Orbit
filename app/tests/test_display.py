"""App-local rendering and data-folder selection without showing a window."""
import json
import os
from pathlib import Path
import sqlite3
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from contextlib import closing

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import display


class DisplayTests(TestCase):
    def setUp(self):
        root = TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.home = Path(root.name).resolve()

    def test_public_installs_are_isolated_and_work_requires_provisioning(self):
        paired = self.home / "pair"
        paired.mkdir()
        ordinary = self.home / "AstraWorkData"
        self.assertEqual(display.workspace(self.home, paired), ordinary)
        (paired / "work-v1").write_text("Astra Work 1")
        self.assertEqual(display.workspace(self.home), ordinary)
        self.assertEqual(display.workspace(self.home, paired), paired)

    def test_startup_does_not_create_or_repair_the_database(self):
        self.assertFalse(display.software_requested(self.home))
        self.assertFalse((self.home / "data").exists())
        (self.home / "data").mkdir()
        path = self.home / "data/astra.sqlite3"
        path.write_bytes(b"incomplete database")
        self.assertFalse(display.software_requested(self.home))
        self.assertEqual(path.read_bytes(), b"incomplete database")

    def test_software_mode_is_opt_in_and_preserves_other_flags(self):
        with patch.dict(os.environ, {"QTWEBENGINE_CHROMIUM_FLAGS": "--disable-sync"}, clear=True):
            display.choose_backend(self.home)
            self.assertNotIn("QT_QUICK_BACKEND", os.environ)
            (self.home / "data").mkdir()
            with closing(sqlite3.connect(self.home / "data/astra.sqlite3")) as con:
                con.execute("CREATE TABLE kv(key TEXT, value TEXT)")
                con.execute("INSERT INTO kv VALUES ('settings', ?)",
                            (json.dumps(dict(softwareRendering=True)),))
                con.commit()
            display.choose_backend(self.home)
            display.choose_backend(self.home)
            self.assertEqual(os.environ["QT_QUICK_BACKEND"], "software")
            self.assertEqual(os.environ["QTWEBENGINE_CHROMIUM_FLAGS"], "--disable-sync --disable-gpu")
