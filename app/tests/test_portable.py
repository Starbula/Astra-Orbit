"""Check the portable join prompt without changing a real tools folder."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import host
from release_info import WORKER_NAME


class PortableTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        support = root / "support"
        support.mkdir()
        self.tools = root / "tools"
        self.tools.mkdir()
        self.normal = self.tools / "AstraBridge.exe"
        self.portable = self.tools / "AstraBridge-Portable.exe"
        self.orbit = self.tools / WORKER_NAME
        (support / "AstraBridge.exe").write_bytes(b"bundled worker")
        (support / "Join.txt").write_text(r".\AstraBridge.exe sessions", encoding="utf8")
        (support / "Integration.md").write_text("Integration", encoding="utf8")
        env = patch.multiple(host, ROOT=root, SUPPORT=support, GUIDES=support)
        env.start()
        self.addCleanup(env.stop)

    def test_two_earlier_helpers_and_existing_guide_are_preserved(self):
        self.normal.write_bytes(b"earlier standard")
        self.portable.write_bytes(b"earlier portable")
        guide = self.tools / "Integration.md"
        guide.write_bytes(b"user guide")
        for _ in range(2):
            text = host.portable_prompt("sandbox-id")["text"]
            self.assertIn(rf".\{WORKER_NAME} sessions", text)
            self.assertIn("sandbox-id", text)
        self.assertEqual(self.orbit.read_bytes(), b"bundled worker")
        self.assertEqual(self.normal.read_bytes(), b"earlier standard")
        self.assertEqual(self.portable.read_bytes(), b"earlier portable")
        self.assertEqual(guide.read_bytes(), b"user guide")
        self.assertEqual(len(list(self.tools.iterdir())), 4)

    def test_existing_names_remain_preferred_and_no_unrelated_helper_is_overwritten(self):
        self.assertIn("AstraBridge.exe sessions", host.portable_prompt("test")["text"])
        self.normal.write_bytes(b"old one")
        self.assertIn("AstraBridge-Portable.exe sessions", host.portable_prompt("test")["text"])
        self.portable.write_bytes(b"old two")
        self.orbit.write_bytes(b"old three")
        with self.assertRaises(ValueError):
            host.portable_prompt("test")
        self.assertEqual([path.read_bytes() for path in (self.normal, self.portable, self.orbit)],
                         [b"old one", b"old two", b"old three"])


class SourcePromptTests(unittest.TestCase):
    def test_source_prefers_local_venv_even_after_a_build(self):
        with tempfile.TemporaryDirectory(prefix="Astra source ") as temp:
            repo = Path(temp)
            (repo / "app").mkdir()
            (repo / "astra_bridge.py").touch()
            with patch.object(host, "ASSETS", repo / "app"):
                first = host.source_prompt("selected-session")["text"]
                self.assertIn(r"python .\astra_bridge.py sessions", first)
                python = repo / ".venv/Scripts/python.exe"
                python.parent.mkdir(parents=True)
                python.touch()
                (repo / "support").mkdir()
                (repo / "support/AstraBridge.exe").touch()
                text = host.source_prompt("selected-session")["text"]
                self.assertIn(r".\.venv\Scripts\python.exe .\astra_bridge.py sessions", text)
                self.assertTrue(text.startswith(f"Astra folder: {repo}\nSession ID: selected-session\n"))
                self.assertIn("app/Integration.md", text)
                self.assertNotIn("AstraBridge.exe", text)
                self.assertFalse((repo / "AstraWorkData").exists())

    def test_missing_source_helper_reports_a_clear_error(self):
        with tempfile.TemporaryDirectory() as temp:
            with patch.object(host, "ASSETS", Path(temp) / "app"):
                with self.assertRaisesRegex(ValueError, "astra_bridge.py"):
                    host.source_prompt("selected-session")
