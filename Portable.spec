# -*- mode: python ; coding: utf-8 -*-
from pathlib import Path
from runpy import run_path
import sys

from PyInstaller.utils.hooks.qt import pyside6_library_info

home = Path(SPECPATH)
app = home / "app"
release = run_path(str(app / "release_info.py"))

# WebEngine uses Qt Quick libraries but this Widgets app imports no QML plugins.
pyside6_library_info.collect_qtqml_files = lambda: ([], [])
extras = [
    (str(app / "Integration.md"), "docs"),
    (str(app / "Join.txt"), "docs"),
    (str(app / "web"), "web"),
    (str(home / "support" / "AstraBridge.exe"), "support"),
]
# Require the explicit switch even when an earlier build left a helper behind.
if "--with-work" in sys.argv:
    extras.append((str(home / "docs" / "work-v1"), "docs"))
if "--with-dictation" in sys.argv:
    extras.append((str(home / "support" / "AstraDictate.exe"), "support"))

a = Analysis(
    [str(app / "main.py")],
    pathex=[str(app)],
    datas=extras,
    hiddenimports=["PySide6.QtWebChannel", "PySide6.QtPrintSupport"],
    excludes=["tkinter", "PyQt6", "numpy", "matplotlib", "PIL", "scipy",
              "IPython", "pytest", "setuptools", "pip", "venv"],
    optimize=1,
)


def needed(name):
    key = name.replace("\\", "/").lower()
    if "/qml/" in key or ".debug." in key or key.endswith(".pdb"):
        return False
    if "/qtwebengine_locales/" in key and not key.endswith(("/en-us.pak", "/en-gb.pak")):
        return False
    if key.endswith(".qm") and "/translations/" in key:
        return False
    return True


a.datas = [item for item in a.datas if needed(item[0])]
a.binaries = [item for item in a.binaries if needed(item[0])]
pyz = PYZ(a.pure)
exe = EXE(
    pyz, a.scripts, a.binaries, a.datas, [],
    name=release["APP_NAME"],
    upx=False,
    console=False,
    icon=str(app / "web" / "assets" / "astra.png"),
)
