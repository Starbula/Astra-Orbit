# Dependency notices

The [MIT licence](LICENSE) covers the original Astra Orbit source, documentation and artwork, including the stars, cursors and nebula. It does not change the terms for third-party components or grant rights in third-party brands.

This repository contains source files and project artwork. It does not bundle Python, Qt, Codex, model weights, precompiled helpers or dependency wheels.

| Component | Purpose | Where to find the applicable notices |
| --- | --- | --- |
| [Python](https://www.python.org/) | Application and bridge runtime | Python installation’s LICENSE file |
| [PySide6 / Qt for Python](https://www.qt.io/qt-for-python) and Shiboken6 | Window, WebChannel and WebEngine, including Chromium components | Installed packages’ licence files and Qt third-party notices |
| [PyInstaller](https://pyinstaller.org/) | Optional Windows packaging | PyInstaller licence and bootloader exception |
| [Pillow](https://python-pillow.org/) | Converts the application icon during packaging | Pillow distribution’s licence files |
| .NET Framework and System.Speech | Optional Windows dictation | Windows system components |
| [FFmpeg](https://ffmpeg.org/) | Optional developer demo recording | Licence of the local FFmpeg build |

A generated portable executable contains runtime components absent from this source archive. Before distributing binaries, review the exact versions, notices, licence texts and redistribution requirements of the components you include. This source package does not include a binary release.
