"""Let Windows recognise a resizable window with an app-drawn title bar."""
import ctypes
from ctypes import wintypes
from PySide6.QtCore import QRect, QTimer
from PySide6.QtGui import QGuiApplication, QCursor

GWL_STYLE = -16
RESIZABLE = 0x00040000 | 0x00010000 | 0x00020000  # thick frame, maximise, minimise
WM_NCCALCSIZE, WM_MOVING, WM_SIZING = 0x83, 0x216, 0x214
WM_ENTERSIZEMOVE, WM_EXITSIZEMOVE = 0x231, 0x232
WM_CANCELMODE, WM_KEYDOWN, VK_ESCAPE = 0x1F, 0x100, 0x1B


def notify_taskbar(window):
    """Request a taskbar notification without flashing the application frame."""
    if window.isActiveWindow() or QGuiApplication.platformName() != "windows":
        return

    class FlashInfo(ctypes.Structure):
        _fields_ = [("cbSize", wintypes.UINT), ("hwnd", wintypes.HWND),
                    ("dwFlags", wintypes.DWORD), ("uCount", wintypes.UINT),
                    ("dwTimeout", wintypes.DWORD)]

    # FLASHW_TRAY only. Leave the title bar and focus untouched.
    info = FlashInfo(ctypes.sizeof(FlashInfo), int(window.winId()), 2, 3, 0)
    ctypes.windll.user32.FlashWindowEx(ctypes.byref(info))


def enable(window):
    if (QGuiApplication.platformName() != 'windows' or window.isFullScreen()
            or window.isMinimized() or not window.isVisible()):
        return
    user = ctypes.windll.user32
    hwnd = wintypes.HWND(int(window.winId()))
    style = user.GetWindowLongW(hwnd, GWL_STYLE)
    if style & RESIZABLE != RESIZABLE:
        user.SetWindowLongW(hwnd, GWL_STYLE, style | RESIZABLE)
        # Recalculate the client area without showing, activating or moving it.
        user.SetWindowPos(hwnd, None, 0, 0, 0, 0, 0x37)


def half(area, point):
    if area.width() < 2 or area.height() < 1:
        return None
    if point.y() <= area.top() + 5 or point.y() >= area.bottom() - 5:
        return None  # Preserve the shell's native top and corner targets.
    mid = area.width() // 2
    if point.x() <= area.left() + 3:
        return QRect(area.left(), area.top(), mid, area.height())
    if point.x() >= area.right() - 3:
        return QRect(area.left() + mid, area.top(), area.width()-mid, area.height())
    return None


def fallback(area, point, frame, minimum):
    """Use logical Qt coordinates throughout. The shell gets first choice."""
    target = half(area, point)
    if target is None or minimum.width() > target.width() or minimum.height() > target.height():
        return None
    if target.left() == area.left():
        return target if frame.left() < area.left() - 12 else None
    return target if frame.right() > area.right() + 12 else None


def cancel(window):
    window._snap_origin = window._snap_pending = None
    window._snap_moving = False


def dropped(window, point, screen):
    origin = window._snap_origin
    cancel(window)
    if not screen or origin is None or window.frameGeometry() == origin:
        return
    # Any later move, resize, cancellation or window-state change invalidates
    # this callback, even if the window has since returned to normal.
    token = window._snap_pending = object()
    def finish():
        if getattr(window, '_snap_pending', None) is not token:
            return
        window._snap_pending = None
        if (not window.isVisible() or window.isFullScreen() or window.isMaximized()
                or window.isMinimized() or screen not in QGuiApplication.screens()):
            return
        frame = window.frameGeometry()
        if frame == origin:
            return  # Escape can restore the original frame after the native event.
        target = fallback(screen.availableGeometry(), point, frame, window.minimumSize())
        if target is not None:
            window.setGeometry(target)
    QTimer.singleShot(130, window, finish)


def frame_insets(user, hwnd):
    # WM_NCCALCSIZE supplies native pixels. Don't scale a second time in Qt.
    if hasattr(user, 'GetSystemMetricsForDpi') and hasattr(user, 'GetDpiForWindow'):
        dpi = user.GetDpiForWindow(hwnd)
        if dpi:
            padding = user.GetSystemMetricsForDpi(92, dpi)
            return (user.GetSystemMetricsForDpi(32, dpi) + padding,
                    user.GetSystemMetricsForDpi(33, dpi) + padding)
    padding = user.GetSystemMetrics(92)
    return user.GetSystemMetrics(32) + padding, user.GetSystemMetrics(33) + padding


def event(window, message):
    if QGuiApplication.platformName() != 'windows' or not message:
        return None
    msg = wintypes.MSG.from_address(int(message))
    if msg.message == WM_NCCALCSIZE and msg.wParam and not window.isFullScreen():
        # Keep the themed client border and omit the standard caption.
        if msg.lParam and window.isMaximized():
            rect = wintypes.RECT.from_address(msg.lParam)
            dx, dy = frame_insets(ctypes.windll.user32, wintypes.HWND(msg.hWnd))
            if rect.right - rect.left > 2*dx and rect.bottom - rect.top > 2*dy:
                rect.left += dx
                rect.right -= dx
                rect.top += dy
                rect.bottom -= dy
        return True, 0
    if msg.message == WM_ENTERSIZEMOVE:
        cancel(window)
        window._snap_origin = window.frameGeometry()
    elif msg.message in (WM_CANCELMODE, WM_SIZING) or (msg.message == WM_KEYDOWN and msg.wParam == VK_ESCAPE):
        cancel(window)
    elif msg.message == WM_MOVING and getattr(window, '_snap_origin', None) is not None:
        window._snap_moving = True
    elif msg.message == WM_EXITSIZEMOVE:
        if getattr(window, '_snap_moving', False):
            point = QCursor.pos()
            dropped(window, point, QGuiApplication.screenAt(point))
        else:
            cancel(window)
    return None
