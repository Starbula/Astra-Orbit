"""Exercise screenshot attachments offline. Never use a live inbox or clipboard."""
import base64
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

from PySide6.QtCore import QByteArray, QBuffer, QIODevice
from PySide6.QtGui import QColor, QImage

APP = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(APP))
import screenshots
import storage


class ScreenshotTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        image = QImage(960, 480, QImage.Format.Format_ARGB32)
        image.fill(QColor("#724de5"))
        data = QByteArray()
        stream = QBuffer(data)
        if not stream.open(QIODevice.WriteOnly) or not image.save(stream, "PNG"):
            raise RuntimeError("Qt PNG encoding failed")
        stream.close()
        cls.png = bytes(data)
        cls.paste = screenshots.PREFIX + base64.b64encode(cls.png).decode("ascii")

    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=APP)
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.directory = self.root / "data" / "screenshots"
        self.draft = {"paste": self.paste, "name": "Screenshot.png", "width": 2, "height": 1}

    def test_real_send_and_read_at_both_sizes(self):
        with patch.object(storage, "ROOT", self.root), patch.dict(os.environ, ASTRA_DB="test.sqlite"):
            worker = storage.dispatch("work", {"task": "Check an isolated screenshot"})
            item = {"session": worker["session"], "targets": [worker["id"]],
                    "attachments": [self.draft], "text": ""}
            self.assertFalse(self.directory.exists())
            receipt = screenshots.send(self.root, item, storage.dispatch)
            inbox = storage.dispatch("inbox", {"session": worker["session"], "id": worker["id"]})
            message, = inbox["messages"]
            self.assertEqual(message["id"], receipt["id"])
            file, = message["attachments"]
            self.assertIn("paste", item["attachments"][0])
            self.assertNotIn("paste", file)
            self.assertTrue(file["screenshot"])
            self.assertRegex(file["name"], r"^Screenshot-[0-9a-f]{32}\.png$")
            self.assertEqual(Path(file["path"]), self.directory / file["name"])
            self.assertEqual(Path(file["path"]).read_bytes(), self.png)
            self.assertEqual((file["width"], file["height"], file["size"]), (960, 480, len(self.png)))
            for full, dims in ((False, (640, 320)), (True, (960, 480))):
                with self.subTest(full=full):
                    uri = screenshots.read(self.root, file["name"], full=full)
                    self.assertTrue(uri.startswith(screenshots.PREFIX))
                    image = QImage.fromData(base64.b64decode(uri[len(screenshots.PREFIX):]))
                    self.assertEqual((image.width(), image.height()), dims)
                    self.assertEqual(image.pixelColor(0, 0), QColor("#724de5"))

    def test_dispatch_failure_removes_only_new_files(self):
        self.directory.mkdir(parents=True)
        existing = self.directory / ("Screenshot-" + "a" * 32 + ".png")
        existing.write_bytes(self.png)
        ordinary = {"name": existing.name, "path": str(existing)}
        def reject(op, payload):
            self.assertEqual(op, "send")
            first, second, third = payload["attachments"]
            self.assertEqual(first, ordinary)
            self.assertNotEqual(second["path"], third["path"])
            for shot in (second, third):
                self.assertEqual(Path(shot["path"]).read_bytes(), self.png)
            raise RuntimeError("Dispatch declined")
        with self.assertRaisesRegex(RuntimeError, "Dispatch declined"):
            screenshots.send(self.root, {"attachments": [ordinary, self.draft, self.draft]}, reject)
        self.assertEqual(list(self.directory.iterdir()), [existing])
        self.assertEqual(existing.read_bytes(), self.png)

    def test_bad_second_image_rolls_back_first(self):
        dispatch = Mock()
        for bad in (None, "file:///local.png", screenshots.PREFIX + "%%%!",
                    screenshots.PREFIX + base64.b64encode(b"bad png").decode("ascii")):
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    screenshots.send(self.root, {"attachments": [self.draft, {"paste": bad}]}, dispatch)
                self.assertEqual(list(self.directory.iterdir()), [])
        dispatch.assert_not_called()

    def test_unsafe_names_and_missing_or_broken_images(self):
        valid = "Screenshot-" + "1" * 32 + ".png"
        self.directory.mkdir(parents=True)
        for invalid in (None, "../" + valid, "..\\" + valid, str(self.root / valid), "Screenshot.png",
                        valid + ".exe", valid + "\n", "Screenshot-" + "z" * 32 + ".png"):
            with self.subTest(invalid=invalid), self.assertRaisesRegex(ValueError, "Invalid screenshot name"):
                screenshots.read(self.root, invalid)
        with self.assertRaises(ValueError):
            screenshots.read(self.root, valid)
        (self.directory / valid).write_bytes(b"broken")
        with self.assertRaises(ValueError):
            screenshots.read(self.root, valid)

    def test_attachment_count_and_byte_limits(self):
        self.assertEqual((screenshots.LIMIT, screenshots.TOTAL), (12_000_000, 24_000_000))
        dispatch = Mock()
        with self.assertRaises(ValueError):
            screenshots.send(self.root, {"attachments": [self.draft] * 9}, dispatch)
        # Scale the thresholds to the fixture so no multi-megabyte allocation is needed.
        with patch.object(screenshots, "LIMIT", len(self.png) - 4), self.assertRaises(ValueError):
            screenshots.send(self.root, {"attachments": [self.draft]}, dispatch)
        with patch.object(screenshots, "TOTAL", len(self.png) * 2 - 1), self.assertRaises(ValueError):
            screenshots.send(self.root, {"attachments": [self.draft] * 2}, dispatch)
        dispatch.assert_not_called()
        self.assertEqual(list(self.directory.iterdir()), [])
        screenshots.send(self.root, {"attachments": [self.draft] * 8}, dispatch)
        dispatch.assert_called_once()
        self.assertEqual(len(list(self.directory.iterdir())), 8)


if __name__ == "__main__":
    unittest.main()
