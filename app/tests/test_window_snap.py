"""Simulated monitors and native messages only. No desktop input or real window."""
import ctypes
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from PySide6.QtCore import QPoint, QRect, QSize
import window_snap as snap


class SnapTests(unittest.TestCase):
    def setUp(self):
        self.area = QRect(-1601, 40, 1601, 910)
        self.edge = QPoint(-1601, 400)
        self.crossing = QRect(-1700, 230, 920, 600)
        self.minimum = QSize(530, 440)

    def test_odd_width_negative_origin_and_native_corners(self):
        self.assertEqual(snap.half(self.area, self.edge), QRect(-1601, 40, 800, 910))
        self.assertEqual(snap.half(self.area, QPoint(-1, 500)), QRect(-801, 40, 801, 910))
        for p in (self.area.topLeft(), self.area.bottomRight(), self.area.center()):
            self.assertIsNone(snap.half(self.area, p))

    def test_fallback_only_for_the_edge_crossed_and_when_minimum_fits(self):
        self.assertEqual(snap.fallback(self.area, self.edge, self.crossing, self.minimum),
                         snap.half(self.area, self.edge))
        self.assertIsNone(snap.fallback(self.area, self.edge, self.crossing, QSize(825, 420)))
        self.assertIsNone(snap.fallback(self.area, self.edge, self.crossing, QSize(530, 920)))
        self.assertIsNone(snap.fallback(self.area, self.edge, QRect(-800, 50, 900, 800), self.minimum))
        self.assertIsNone(snap.fallback(self.area, self.edge, self.area, self.minimum))

    def test_native_insets_apply_display_dpi_once_and_handle_missing_dpi(self):
        user = Mock()
        user.GetDpiForWindow.return_value = 144
        pixels = {32: 9, 33: 10, 92: 4}
        user.GetSystemMetricsForDpi.side_effect = lambda n, dpi: pixels[n] if dpi == 144 else 0
        self.assertEqual(snap.frame_insets(user, None), (13, 14))
        user.GetDpiForWindow.return_value = 0
        user.GetSystemMetrics.side_effect = {32: 5, 33: 6, 92: 3}.__getitem__
        self.assertEqual(snap.frame_insets(user, None), (8, 9))

    def test_native_caption_and_fullscreen(self):
        window = Mock()
        window.isMaximized.return_value = True
        window.isFullScreen.return_value = False
        rect = snap.wintypes.RECT(-8, -9, 1608, 909)
        msg = snap.wintypes.MSG()
        msg.message, msg.wParam, msg.lParam = snap.WM_NCCALCSIZE, 1, ctypes.addressof(rect)
        with patch.object(snap, "QGuiApplication") as app, patch.object(snap, "ctypes", wraps=ctypes), \
             patch.object(snap, "frame_insets", return_value=(8, 9)):
            app.platformName.return_value = "windows"
            self.assertEqual(snap.event(window, ctypes.addressof(msg)), (True, 0))
            self.assertEqual((rect.left,rect.top,rect.right,rect.bottom), (0,0,1600,900))
            window.isFullScreen.return_value = True
            self.assertIsNone(snap.event(window, ctypes.addressof(msg)))
            self.assertEqual((rect.left,rect.top,rect.right,rect.bottom), (0,0,1600,900))

    def test_cancelled_resized_or_superseded_drop_cannot_snap(self):
        window, screen = Mock(), Mock()
        window.minimumSize.return_value = self.minimum
        window.isVisible.return_value = True
        window.isFullScreen.return_value = window.isMaximized.return_value = window.isMinimized.return_value = False
        screen.availableGeometry.return_value = self.area
        msg = snap.wintypes.MSG()
        def event(code, key=0):
            msg.message, msg.wParam = code, key
            snap.event(window, ctypes.addressof(msg))
        def begin():
            window.frameGeometry.return_value = QRect(-1400, 180, 900, 700)
            event(snap.WM_ENTERSIZEMOVE)
            event(snap.WM_MOVING)
            window.frameGeometry.return_value = self.crossing
        with patch.object(snap, "QGuiApplication") as app, patch.object(snap, "QCursor") as cursor, \
             patch.object(snap, "QTimer") as timer:
            app.platformName.return_value = "windows"
            app.screenAt.return_value = screen
            app.screens.return_value = [screen]
            cursor.pos.return_value = self.edge
            for code in (snap.WM_CANCELMODE, snap.WM_SIZING, snap.WM_KEYDOWN):
                begin()
                event(code, snap.VK_ESCAPE)
                event(snap.WM_EXITSIZEMOVE)
            timer.singleShot.assert_not_called()
            begin()
            event(snap.WM_EXITSIZEMOVE)
            stale = timer.singleShot.call_args.args[-1]
            begin()
            stale()
            window.setGeometry.assert_not_called()
            event(snap.WM_EXITSIZEMOVE)
            timer.singleShot.call_args.args[-1]()
            window.setGeometry.assert_called_once_with(snap.half(self.area, self.edge))
