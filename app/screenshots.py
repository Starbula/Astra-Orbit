"""Convert user-initiated image pastes into ordinary local file attachments at Send."""
import base64
import re
import uuid
from pathlib import Path
from PySide6.QtCore import QByteArray, QBuffer, QIODevice, Qt
from PySide6.QtGui import QImageReader

LIMIT = 12_000_000
TOTAL = 24_000_000
PREFIX = "data:image/png;base64,"
NAME = re.compile(r"Screenshot-[0-9a-f]{32}\.png")

def folder(root):
    path = Path(root) / "data" / "screenshots"
    if path.resolve() != path.absolute():
        raise ValueError("Screenshots need a local data directory.")
    return path

def validate(data):
    if not isinstance(data,str) or not data.startswith(PREFIX) or len(data)>LIMIT*4//3+len(PREFIX):
        raise ValueError("Paste a PNG screenshot of up to 12 MB.")
    raw = base64.b64decode(data[len(PREFIX):], validate=True)
    buf = QBuffer()
    buf.setData(raw)
    buf.open(QIODevice.ReadOnly)
    reader = QImageReader(buf, b"png")
    size = reader.size()
    if size.isEmpty() or size.width()*size.height()>32_000_000:
        raise ValueError("Screenshot must be at most 32 megapixels.")
    if reader.read().isNull():
        raise ValueError("The pasted screenshot could not be decoded.")
    return raw, size

def send(root, message, dispatch):
    files = message.get("attachments", [])
    if not isinstance(files, list) or len(files)>8:
        raise ValueError("Attach up to eight files.")
    outgoing, created, total = [], [], 0
    try:
        for file in files:
            if "paste" not in file:
                outgoing.append(file)
                continue
            raw, size = validate(file["paste"])
            total += len(raw)
            if total>TOTAL:
                raise ValueError("Keep pasted screenshots under 24 MB per message.")
            directory = folder(root)
            directory.mkdir(parents=True, exist_ok=True)
            target = directory / ("Screenshot-" + uuid.uuid4().hex + ".png")
            with target.open("xb") as stream:
                created.append(target)
                stream.write(raw)
            outgoing.append(dict(path=str(target),name=target.name,size=len(raw),
                                 width=size.width(),height=size.height(),screenshot=True))
        return dispatch("send", dict(message, attachments=outgoing))
    except Exception:
        for path in created:
            path.unlink(missing_ok=True)
        raise

def read(root, name, full=False):
    # Never use message-supplied paths for automatic image previews.
    if not isinstance(name,str) or not NAME.fullmatch(name):
        raise ValueError("Invalid screenshot name.")
    path = folder(root) / name
    if path.resolve()!=path or not path.is_file() or path.stat().st_size>LIMIT:
        raise ValueError("This screenshot is no longer available locally.")
    reader = QImageReader(str(path), b"png")
    size = reader.size()
    if size.isEmpty() or size.width()*size.height()>32_000_000:
        raise ValueError("Invalid screenshot.")
    if not full and max(size.width(), size.height())>640:
        reader.setScaledSize(size.scaled(640,640,Qt.KeepAspectRatio))
    image = reader.read()
    data = QByteArray()
    buf = QBuffer(data)
    buf.open(QIODevice.WriteOnly)
    if image.isNull() or not image.save(buf, "PNG"):
        raise ValueError("Screenshot unavailable.")
    return PREFIX + bytes(data.toBase64()).decode("ascii")

