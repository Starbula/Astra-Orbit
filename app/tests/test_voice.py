"""Speech lifecycle checks use a pipe-based fake. No device access or permissions."""
from pathlib import Path
import sys
from time import monotonic
import unittest
from unittest.mock import patch

from PySide6.QtCore import QCoreApplication, QProcess
from PySide6.QtTest import QTest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from voice import VoiceInput


STREAM = """
import sys
take = 1
print("READY")
print("PARTIAL first")
for command in sys.stdin:
    if command.strip() == "STOP":
        print("REVIEW first" if take == 1 else "TEXT second")
        print("IDLE")
    elif command.strip() == "START":
        take += 1
        print("READY")
    else:
        raise SystemExit(2)
"""


class SimulatedVoice(VoiceInput):
    def launch(self, p):
        p.start(sys.executable, ["-I", "-B", "-u", "-c", STREAM])


class VoiceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QCoreApplication.instance() or QCoreApplication([])

    def setUp(self):
        self.events = []
        self.voice = SimulatedVoice(None, Path(sys.executable),
                                    lambda *event: self.events.append(event))
        self.addCleanup(self.cleanup)

    def cleanup(self):
        self.voice.cancel()
        self.until(lambda: not self.voice.findChildren(QProcess))

    def until(self, predicate):
        deadline = monotonic() + 5
        while not predicate() and monotonic() < deadline:
            QTest.qWait(10)
        self.assertTrue(predicate(), self.events)

    def record(self):
        self.voice.start("1")
        self.until(lambda: ("1", "PARTIAL", "first") in self.events)
        return self.voice.process

    def stop(self):
        self.voice.stop()
        self.until(lambda: self.voice.idle is not None)

    def test_idle_does_not_report_text_or_restart_until_another_click(self):
        first = self.record()
        self.stop()
        self.assertFalse(self.voice.timer.isActive())
        self.assertTrue(self.voice.idle_timer.isActive())
        self.assertIsNone(self.voice.process)
        self.assertEqual(self.events, [("1", "READY", ""), ("1", "PARTIAL", "first"),
                                      ("1", "REVIEW", "first"), ("1", "END", "")])
        self.voice.start("2")
        self.assertIs(first, self.voice.process)
        self.until(lambda: ("2", "READY", "") in self.events)
        self.stop()
        self.assertEqual(self.events[-2:], [("2", "TEXT", "second"), ("2", "END", "")])

    def test_expired_idle_process_is_never_reused(self):
        first = self.record()
        self.stop()
        self.voice.idle_until = 0
        self.voice.start("2")
        self.assertIsNot(self.voice.process, first)
        self.until(lambda: ("2", "PARTIAL", "first") in self.events)
        self.assertNotIn(("2", "CANCEL", ""), self.events)

    def test_idle_timeout_releases_helper_without_a_second_end_event(self):
        self.record()
        self.stop()
        self.voice.idle_timer.start(1)
        self.until(lambda: self.voice.idle is None and not self.voice.findChildren(QProcess))
        self.assertEqual([e for e in self.events if e[1] == "END"], [("1", "END", "")])

    def test_cancellation_does_not_block_or_leak_words_into_a_new_take(self):
        self.record()
        with patch.object(QProcess, "waitForFinished", side_effect=AssertionError("blocking wait")):
            self.voice.cancel()
        self.assertEqual(self.events[-1], ("1", "CANCEL", ""))
        self.voice.start("2")
        self.until(lambda: ("2", "PARTIAL", "first") in self.events)
        self.assertNotIn(("1", "END", ""), self.events)
