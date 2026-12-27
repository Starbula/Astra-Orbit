"""Run Astra from a Windows checkout with the dependencies already installed."""

import argparse
from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parent
APP = ROOT / "app"


def prepare():
    if sys.platform != "win32" or sys.version_info < (3, 10) or sys.maxsize < 2**32:
        raise RuntimeError("Use 64-bit Python 3.11 for Windows.")
    for rel in ("requirements.txt", "astra_bridge.py", "app/main.py", "app/host.py",
                "app/Integration.md", "app/Join.txt", "app/web/index.html", "app/web/creatures.js",
                "app/web/assets/astra.png", "app/web/assets/nebula.png"):
        if not (ROOT / rel).is_file():
            raise RuntimeError(f"Missing {rel}. Extract the complete source archive first.")

    import PySide6
    from PySide6 import QtWebEngineWidgets, QtWebChannel, QtPrintSupport

    installed = "PySide6==" + PySide6.__version__
    if installed != (ROOT / "requirements.txt").read_text(encoding="utf-8-sig").strip():
        raise ImportError("This project requires the PySide6 version in requirements.txt.")
    qt = Path(PySide6.__file__).resolve().parent
    for resource in ("QtWebEngineProcess.exe", "resources", "translations/qtwebengine_locales"):
        if not (qt / resource).exists():
            raise ImportError(f"Qt resource unavailable at {qt / resource}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check files without opening a window.")
    args = parser.parse_args()
    prepare()
    sys.path.insert(0, str(APP))
    import main as desktop

    if args.check:
        for script in [ROOT / "astra_bridge.py", *APP.glob("*.py")]:
            compile(script.read_bytes(), str(script), "exec")
        print("OK. Python, Qt WebEngine, application files and the source bridge are present.")
        return 0
    desktop.prepare_display()
    app = desktop.QApplication([sys.argv[0]])
    app.setApplicationName("Astra Agent Command Centre")
    sys.excepthook = desktop.report_error
    window = desktop.Astra()
    window.show()
    return app.exec()


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (ImportError, OSError, RuntimeError, SyntaxError) as exc:
        print(f"Astra could not start. {exc}\nSee the Windows setup in README.md.", file=sys.stderr)
        raise SystemExit(1)
