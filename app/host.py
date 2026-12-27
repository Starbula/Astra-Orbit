"""Local, typed boundary between the Qt window and Astra's on-disk bridge."""
import base64
import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PySide6.QtCore import Qt, QObject, Slot, Signal, QByteArray, QBuffer, QIODevice, QFileSystemWatcher
from PySide6.QtGui import QImageReader, QGuiApplication, QImage, QPainter
from PySide6.QtWidgets import QApplication, QFileDialog, QMessageBox
import bridge

import storage
from release_info import VERSION, WORKER_NAME
import screenshots
import window_snap
from voice import VoiceInput, check_speech
from shutil import copyfile
import tempfile
import filecmp
ROOT=storage.ROOT
PAIRED = False
ASSETS=Path(__file__).resolve().parent
PACKAGED = bool(getattr(__import__("sys"),"frozen",False))
SUPPORT = (ASSETS if PACKAGED else ASSETS.parent)/"support"
GUIDES = ASSETS/"docs" if PACKAGED else ASSETS

def source_prompt(sid):
    """Point the worker at this checkout, even if a portable build also exists."""
    folder = ASSETS.parent
    if not (folder / "astra_bridge.py").is_file():
        raise ValueError("Missing astra_bridge.py. Extract the complete source tree.")
    venv = folder / ".venv" / "Scripts" / "python.exe"
    python = r".\.venv\Scripts\python.exe" if venv.is_file() else "python"
    template = (GUIDES / "Join.txt").read_text("utf-8-sig")
    template = template.replace(r".\AstraBridge.exe", python + r" .\astra_bridge.py")
    template = template.replace("Integration.md", "app/Integration.md")
    return {"text": f"Astra folder: {folder}\nSession ID: {sid}\n{template}"}


def portable_prompt(sid):
    # No shell is started. Publish only the bundled CLI into the user's portable folder.
    folder=ROOT/"tools"
    folder.mkdir(exist_ok=True)
    original=SUPPORT/"AstraBridge.exe"
    for filename in ("AstraBridge.exe", "AstraBridge-Portable.exe", WORKER_NAME):
        target = folder / filename
        if target.is_symlink():
            continue
        if not target.exists():
            with tempfile.NamedTemporaryFile(delete=False,dir=folder) as f:
                candidate=Path(f.name)
            try:
                copyfile(original,candidate)
                # Do not replace another portable window's concurrent install.
                if os.name == "nt":
                    candidate.rename(target)
                else:
                    os.link(candidate, target)
            except FileExistsError:
                pass
            finally:
                candidate.unlink(missing_ok=True)
        if not target.is_symlink() and target.is_file() and filecmp.cmp(original,target,shallow=False):
            break
    else:
        raise ValueError("All three worker filenames in AstraWorkData/tools are in use. No files were replaced.")
    guide=folder/"Integration.md"
    if not guide.exists():
        copyfile(GUIDES/"Integration.md",guide)
    template=(GUIDES/"Join.txt").read_text("utf-8-sig")
    template=template.replace('AstraBridge.exe',target.name)
    return {"text":f"Astra folder: {folder}\nSession ID: {sid}\n"+template}

OPS = {"snapshot", "send", "read", "settings", "customize", "create", "switch", "composing",
       "archive", "manage", "events", "sessions","reset_rapport","bubble_shown","gesture"}

def play_video(path):
    """Ask Windows to play an approved local MP4. No shell command or URL input."""
    from PySide6.QtCore import QUrl
    from PySide6.QtGui import QDesktopServices
    file = Path(path).resolve(strict=True)
    if (not file.is_file() or file.suffix.lower() != ".mp4" or
            len(file.drive) != 2 or ":" in str(file)[2:]):
        raise ValueError("Select an MP4 on a local drive.")
    with file.open("rb") as stream:
        if stream.read(12)[4:8] != b"ftyp":
            raise ValueError("This file does not have an MP4 header.")
    if not QDesktopServices.openUrl(QUrl.fromLocalFile(str(file))):
        raise ValueError("Windows could not open this MP4. Check the default video player.")
    return {"opened": True}


def attachment(path):
    file = Path(path)
    if not file.is_file() or file.stat().st_size > 12_000_000:
        raise ValueError("Preview requires a local file up to 12 MB.")
    ext = file.suffix.lower()
    if ext in {".png",".jpg",".jpeg",".webp",".bmp",".gif"}:
        r = QImageReader(path)
        if not r.size().isValid() or r.size().width()*r.size().height()>32_000_000:
            raise ValueError("Invalid or oversized image.")
        r.setAutoTransform(True)
        if max(r.size().width(),r.size().height()) > 900:
            r.setScaledSize(r.size().scaled(900,900,Qt.KeepAspectRatio))
        img = r.read()
        data = QByteArray()
        buf = QBuffer(data)
        buf.open(QIODevice.WriteOnly)
        if img.isNull() or not img.save(buf, "PNG"):
            raise ValueError("Image preview failed.")
        return {"image":"data:image/png;base64,"+bytes(data.toBase64()).decode()}
    if ext not in {".txt",".py",".js",".css",".json",".md",".csv",".html",".qml",".xml",".log",".ini",".ts",".rs",".cpp",".toml",".yaml",".diff"}:
        raise ValueError("Inline previews support text, source code and raster images.")
    with file.open("rb") as f:
        return {"text":f.read(20000).decode("utf8","replace")}


def profile_picture(path):
    """Decode a local picker selection into a small, metadata-free square."""
    file = Path(path)
    if not file.is_absolute() or str(file).startswith(("/", chr(92))) or ":" in str(file)[2:]:
        raise ValueError("Choose a picture on a local drive.")
    file = file.resolve(strict=True)
    if len(file.drive)!=2 or not file.is_file() or file.stat().st_size > 12_000_000:
        raise ValueError("Choose a local image up to 12 MB.")
    formats = {".jpg":b"jpeg", ".jpeg":b"jpeg", ".png":b"png", ".webp":b"webp"}
    fmt = formats.get(file.suffix.lower())
    if not fmt:
        raise ValueError("Choose a PNG, JPEG or WebP picture.")
    reader = QImageReader(str(file),fmt)
    reader.setAutoDetectImageFormat(False)
    reader.setAutoTransform(True)
    size=reader.size()
    if size.isEmpty() or size.width()*size.height()>32_000_000:
        raise ValueError("Choose a valid picture up to 32 megapixels.")
    if min(size.width(),size.height())>256:
        reader.setScaledSize(size.scaled(256,256,Qt.KeepAspectRatioByExpanding))
    image=reader.read()
    if image.isNull():
        raise ValueError("Could not read this picture.")
    edge=min(image.width(),image.height())
    crop=image.copy((image.width()-edge)//2,(image.height()-edge)//2,edge,edge)
    thumb=QImage(128,128,QImage.Format_ARGB32_Premultiplied)
    thumb.fill(Qt.transparent)
    with QPainter(thumb) as painter:
        painter.drawImage(0,0,crop.scaled(128,128,Qt.IgnoreAspectRatio,Qt.SmoothTransformation))
    data=QByteArray()
    out=QBuffer(data)
    out.open(QIODevice.WriteOnly)
    if not thumb.save(out,"PNG") or data.size()>80_000:
        raise ValueError("Could not create the profile picture.")
    return "data:image/png;base64,"+bytes(data.toBase64()).decode("ascii")

class Host(QObject):
    finished = Signal(int,str)
    voice = Signal(str,str,str)
    visibility = Signal(bool)
    def __init__(self, window, preview=False):
        super().__init__(window)
        self.window=window
        self.preview=preview
        self.dictation=VoiceInput(self,SUPPORT/"AstraDictate.exe",self.voice.emit)
        self.allowed=set()
        self.picture=None
        self.pool=ThreadPoolExecutor(max_workers=1,thread_name_prefix="astra")
        self.monitor = QFileSystemWatcher(self)
        self.monitor.fileChanged.connect(self.file_changed)
        self.watch_session = ""
        QApplication.instance().aboutToQuit.connect(self.shutdown)

    def file_changed(self, path):
        if self.watch_session:
            self.pool.submit(self.run,0,"observed",{"session":self.watch_session,"path":path})
            # Editors may replace a file atomically when saving it.
            if path not in self.monitor.files() and Path(path).is_file():
                self.monitor.addPath(path)

    def end_watch(self):
        self.watch_session = ""
        if self.monitor.files():
            self.monitor.removePaths(self.monitor.files())

    def shutdown(self):
        self.dictation.cancel()
        self.end_watch()
        self.pool.shutdown(wait=True,cancel_futures=True)

    @Slot()
    def ready(self):
        tag=os.environ.pop("ASTRA_WAIT","")
        if len(tag)==32 and tag.isalnum():
            (ROOT/"data").mkdir(exist_ok=True)
            (ROOT/"data"/("ready-"+tag)).touch()

    @Slot(str)
    def control(self,action):
        w=self.window
        h=w.windowHandle()
        if action=="drag": h.startSystemMove()
        elif action=="min": w.showMinimized()
        elif action=="max":
            w.showNormal() if w.isMaximized() or w.isFullScreen() else w.showMaximized()
        elif action=="full":
            if w.isFullScreen():
                w.showMaximized() if w.was_max else w.showNormal()
            else:
                w.was_max=w.isMaximized()
                w.showFullScreen()
        elif action=="close": w.close()
        elif action in ("top","normal"):
            top=action=="top"
            if bool(w.windowFlags() & Qt.WindowStaysOnTopHint)!=top:
                w.setWindowFlag(Qt.WindowStaysOnTopHint,top)
                w.show()
        elif action=="beep": QApplication.beep()
        elif action=="attention": window_snap.notify_taskbar(w)
        elif action.startswith("resize:") and not w.isFullScreen() and not w.isMaximized():
            edges=Qt.Edge(0)
            for c,edge in zip("lrtb",[Qt.LeftEdge,Qt.RightEdge,Qt.TopEdge,Qt.BottomEdge]):
                if c in action[7:]: edges |= edge
            if edges: h.startSystemResize(edges)

    @Slot(str)
    def copy(self,text):
        QGuiApplication.clipboard().setText(text)

    def pasted(self, image_only):
        # Called only for Paste in a chat composer. Do not watch clipboard changes.
        cb = QGuiApplication.clipboard()
        if cb.mimeData() and cb.mimeData().hasImage():
            image=cb.image()
            if not image.isNull():
                if image.width()*image.height()>32_000_000:
                    raise ValueError("Paste a screenshot up to 32 megapixels.")
                data=QByteArray()
                buf=QBuffer(data)
                buf.open(QIODevice.WriteOnly)
                image.setText("Description","")
                if not image.save(buf,"PNG") or data.size()>screenshots.LIMIT:
                    raise ValueError("Paste a screenshot up to 12 MB.")
                return dict(name="Screenshot.png",width=image.width(),height=image.height(),
                            size=data.size(),paste=screenshots.PREFIX+bytes(data.toBase64()).decode("ascii"))
        if image_only:
            raise ValueError("Copy a screenshot first, then paste it here.")
        return {"text":cb.text()[:64000]}

    @Slot(int,str,str)
    def request(self,seq,op,raw):
        try:
            p=json.loads(raw)
            if not isinstance(p,dict): raise ValueError("Expected an object.")
            if op=="boot":
                import rapport
                return self.reply(seq, {
                    "version": VERSION, "preview": self.preview, "root": str(ROOT),
                    "paired": PAIRED,
                    "picture": storage.profile_picture(),
                    "toneExamples": rapport.tone_examples(),
                    "gestureEffects": rapport.gesture_effects(),
                })
            if op=="pick_picture":
                path=QFileDialog.getOpenFileName(self.window,"Choose a profile picture","",
                                                "Pictures (*.png *.jpg *.jpeg *.webp)")[0]
                if not path:
                    return self.reply(seq,None)
                self.pool.submit(self.run,seq,op,{"path":path})
                return
            if op=="check_voice":
                self.pool.submit(self.run,seq,op,{})
                return
            if op=="paste":
                return self.reply(seq,self.pasted(p.get("imageOnly",True)))
            if op=="voice":
                token=p.get("token")
                if not isinstance(token,str) or not token.isdigit() or len(token)>15:
                    raise ValueError("Invalid dictation request.")
                if p.get("action")=="start":
                    if self.preview or not self.window.isActiveWindow() or self.window.isMinimized():
                        raise ValueError("Open Astra and select a conversation first.")
                    self.dictation.start(token)
                elif token==self.dictation.token:
                    if p.get("action")=="stop":self.dictation.stop()
                    elif p.get("action")=="cancel":self.dictation.cancel()
                return self.reply(seq,True)
            if op=="join":
                self.pool.submit(self.run,seq,op,p)
                return
            if op in ("watch","watching","unwatch"):
                sid=p.get("session")
                if op=="unwatch" or sid!=self.watch_session:
                    self.end_watch()
                if op=="watch" and sid:
                    path=QFileDialog.getOpenFileName(self.window,"Watch a local file for changes",str(ROOT))[0]
                    if path:
                        if path.startswith(("/",chr(92))) or not Path(path).is_absolute():
                            raise ValueError("Choose a local file.")
                        target=Path(path).resolve()
                        if target.is_relative_to(ROOT/"data") or target.suffix in (".sqlite3","-wal","-shm"):
                            raise ValueError("Select a document or source file outside the database directory.")
                        if not self.monitor.addPath(path):
                            raise ValueError("The file is already watched or cannot be monitored.")
                        self.watch_session=sid
                return self.reply(seq,{"files":self.monitor.files()})
            if op in ("switch","create","archive"):
                self.end_watch()
            if op=="pick":
                path=QFileDialog.getOpenFileName(self.window,"Attach a local file",str(ROOT))[0]
                if not path: return self.reply(seq,None)
                self.allowed.add(path)
                return self.reply(seq,{"path":path,"name":Path(path).name,"size":Path(path).stat().st_size})
            if op=="preview":
                path=p["path"]
                if not path or path.startswith(("\\","/")) or not Path(path).is_absolute() or ":" in path[2:]:
                    raise ValueError("Select an absolute local drive path.")
                video = Path(path).suffix.lower() == ".mp4"
                if path not in self.allowed:
                    dialog=QMessageBox(self.window)
                    dialog.setWindowTitle("Open video in Windows?" if video else "Preview local file?")
                    dialog.setTextFormat(Qt.PlainText)
                    prompt = ("Open this local video with your Windows player?" if video else
                              "An agent supplied this path. Read this file for a local preview?")
                    dialog.setText(prompt+"\n\n"+path)
                    dialog.setStandardButtons(QMessageBox.Yes|QMessageBox.Cancel)
                    dialog.setDefaultButton(QMessageBox.Cancel)
                    if dialog.exec()!=QMessageBox.Yes: return self.reply(seq,None)
                    self.allowed.add(path)
                if video:
                    return self.reply(seq,play_video(path))
            elif op=="export":
                path=QFileDialog.getSaveFileName(self.window,"Save local activity report",str(ROOT/"Astra-activity.json"),"JSON (*.json)")[0]
                if not path: return self.reply(seq,None)
                p["path"]=path
            elif op not in OPS and op != "screenshot":
                raise ValueError("Unsupported operation.")
            self.pool.submit(self.run,seq,op,p)
        except Exception as e: self.reply(seq,None,str(e))

    def reply(self,seq,result,error=""):
        if not seq: return
        self.finished.emit(seq,json.dumps({"result":result,"error":error},ensure_ascii=False))

    def run(self,seq,op,p):
        try:
            if op=="pick_picture":
                self.picture=profile_picture(p["path"])
                return self.reply(seq,self.picture)
            if op=="settings" and p.pop("applyPicture",False):
                use_photo=p["settings"].get("avatar")=="Picture"
                if use_photo and not self.picture:
                    raise ValueError("Choose your picture again.")
                result=storage.dispatch(op,p,picture=self.picture if use_photo else "")
                self.picture=None
                return self.reply(seq,result)
            if op=="check_voice":
                return self.reply(seq,check_speech(SUPPORT/"AstraDictate.exe"))
            if op=="send":
                return self.reply(seq,screenshots.send(ROOT,p,bridge.dispatch))
            if op=="screenshot":
                return self.reply(seq,screenshots.read(ROOT,p.get("name"),p.get("full") is True))
            if op=="join":
                prompt = portable_prompt if PACKAGED else source_prompt
                return self.reply(seq, prompt(p.get("session", "")))
            if op=="preview":
                return self.reply(seq,attachment(p["path"]))
            if op=="export":
                report=bridge.dispatch("events",{"session":p["session"]})
                dest=Path(p["path"])
                if dest.suffix.lower()!=".json": dest=dest.with_name(dest.name+".json")
                dest.write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding="utf8")
                return self.reply(seq,{"name":dest.name})
            if op=="snapshot":
                # The store checks its revision before loading messages. A forced
                # read omits that revision. Only the reply needs JSON encoding.
                if p.pop("force", False):
                    p.pop("revision", None)
                snapshot = bridge.dispatch(op, p)
                return self.reply(seq, None if snapshot.get("unchanged") else snapshot)
            return self.reply(seq,bridge.dispatch(op,p))
        except Exception as e:
            self.reply(seq,None,str(e))



