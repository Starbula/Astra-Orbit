"""Verify startup isolation and Qt window transitions without touching the desktop."""
import os
import sys
from pathlib import Path
from unittest.mock import patch

os.environ["QT_QPA_PLATFORM"] = "offscreen"
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
cwd = Path.cwd()
os.environ["ASTRA_DB"] = "disposable.sqlite3"
with patch("tempfile.TemporaryFile", side_effect=AssertionError("Write probe on import")):
    import main
assert main.HOME is None and Path.cwd() == cwd
assert os.environ["ASTRA_DB"] == "disposable.sqlite3"
from verify_support import start, temp, delay, js, shutdown
from shiboken6 import isValid
from PySide6.QtCore import Qt

try:
    home = Path(temp.name).resolve()
    assert main.HOME == main.storage.ROOT == main.host.ROOT == home
    main.log("Isolated display test")
    assert "Isolated display test" in (home / "data/diagnostics.log").read_text()
    with patch.object(Path, "open", side_effect=PermissionError("unavailable")):
        main.log("Simulated log failure")
    print("PASS import preserved cwd and database settings, diagnostics stayed in test home")

    with patch.object(main, "FROZEN", True), patch.object(
        sys, "executable", str(home / "mock" / "Astra.exe")
    ):
        assert main.configure_home() == home / "mock/AstraWorkData"
    with patch.object(main, "ROOT", home / "source" / "app"):
        assert main.configure_home() == home / "source/AstraWorkData"
    main.configure_home(home)
    print("PASS portable and source installs use separate local data folders")

    window = start()
    assert window.windowTitle().endswith("Orbit " + main.VERSION)
    assert window.windowFlags() & Qt.FramelessWindowHint
    assert window.url().toLocalFile() == (main.ROOT / "web/index.html").as_posix()
    assert js("return !!$('#bar') && !!$('#frame')")
    window.showMaximized()
    delay(75)
    assert window.isMaximized()
    window._snap_pending = object()
    window.host.control("full")
    delay(100)
    assert window.isFullScreen() and window._snap_pending is None
    window.host.control("full")
    delay(100)
    assert window.isMaximized() and not window.isFullScreen()
    window.showNormal()
    delay(75)
    window.host.control("full")
    delay(75)
    window.host.control("full")
    delay(100)
    assert not window.isFullScreen() and not window.isMaximized()
    print("PASS local web assets and restored maximised and regular full-screen transitions")

    with patch.object(window.host.dictation, "cancel") as cancel:
        window.showMinimized()
        delay(100)
        assert cancel.called
        window.showNormal()
        delay(100)
        cancel.reset_mock()
        window.hide()
        assert cancel.called
        window.show()
        delay(100)
    page, profile = window.page(), window.profile
    window.close()
    delay(250)
    assert not isValid(page) and not isValid(profile)
    print("PASS dictation cancellation and WebEngine page/profile cleanup")
    start()
    assert js("return !!state.session")
    print("PASS isolated window reopened")
finally:
    import verify_support as fixture
    if fixture.view is not None and not isValid(fixture.view):
        fixture.view = None
    shutdown()
