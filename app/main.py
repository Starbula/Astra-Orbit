"""Astra desktop window. All pages and resources are packaged locally."""
import os
import sys
import tempfile
import traceback
from pathlib import Path
from release_info import VERSION

ROOT=Path(__file__).resolve().parent
FROZEN = bool(getattr(sys,"frozen",False))
HOME = None
# Set resource paths explicitly, including those used by the separate Qt renderer.
if FROZEN:
    qt=ROOT/"PySide6"
else:
    import PySide6
    qt=Path(PySide6.__file__).resolve().parent
os.environ["QTWEBENGINEPROCESS_PATH"]=str(qt/"QtWebEngineProcess.exe")
os.environ["QTWEBENGINE_RESOURCES_PATH"]=str(qt/"resources")
os.environ["QTWEBENGINE_LOCALES_PATH"]=str(qt/"translations"/"qtwebengine_locales")
os.environ.setdefault("QTWEBENGINE_CHROMIUM_FLAGS","--disable-background-networking --disable-component-update --disable-sync")
from PySide6.QtCore import Qt, QUrl, QEvent, QTimer
from PySide6.QtGui import QColor, QPalette, QIcon, QKeySequence, QShortcut
from PySide6.QtWidgets import QApplication,QMessageBox
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWebEngineCore import QWebEnginePage,QWebEngineProfile,QWebEngineSettings,QWebEngineUrlRequestInterceptor
from PySide6.QtWebChannel import QWebChannel
import host
import storage
from host import Host
import window_snap
import display


def default_home():
    base = Path(sys.executable).resolve().parent if FROZEN else ROOT.parent
    provisioned = None
    if (FROZEN and "--verify-portable" not in sys.argv
            and (ROOT / "docs" / "work-v1").is_file()):
        provisioned = Path(r"C:\workspace") / ("AstraWork-" + Path.home().name)
    return display.workspace(base, provisioned)


def prepare_display():
    display.choose_backend(default_home(), "--software-rendering" in sys.argv)


def configure_home(path=None):
    """Select storage before opening a window. Tests supply a disposable path."""
    global HOME
    if path is None:
        home = default_home()
    else:
        home = Path(path).resolve()
    data = home / "data"
    data.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryFile(dir=data) as probe:
        probe.write(b"Astra")
    # Only the desktop entry point should disregard shell database overrides.
    if path is None:
        os.environ.pop("ASTRA_DB", None)
        os.environ.pop("ASTRA_WAIT", None)
    host.PAIRED = path is None and home.name.startswith("AstraWork-")
    HOME = storage.ROOT = host.ROOT = home
    return home


def prepare_window():
    if HOME is not None:
        return
    # Older offscreen harnesses set both locations before constructing Astra.
    if storage.ROOT != ROOT and host.ROOT == storage.ROOT:
        configure_home(storage.ROOT)
        return
    try:
        configure_home()
    except OSError as exc:
        QMessageBox.critical(None, "Astra Agent Command Centre",
                             "Astra cannot write to its data folder.\n" + str(exc))
        raise SystemExit(1) from exc

class LocalOnly(QWebEngineUrlRequestInterceptor):
    def interceptRequest(self,info):
        u=info.requestUrl()
        if u.scheme() in ("data","qrc","about","blob"): return
        if u.isLocalFile() and Path(u.toLocalFile()).resolve().is_relative_to(ROOT/"web"): return
        info.block(True)

class LocalPage(QWebEnginePage):
    def acceptNavigationRequest(self,url,kind,main):
        return main and url==QUrl.fromLocalFile(str(ROOT/"web"/"index.html"))
    def javaScriptConsoleMessage(self,level,msg,line,src):
        if level!=QWebEnginePage.JavaScriptConsoleMessageLevel.InfoMessageLevel:
            log(f"{level.name} {src.split('/')[-1]}:{line} {msg}")

def log(message):
    # Storage can disappear while the app is running. Keep exceptions in a Qt
    # callback from recursively triggering another error in the logger.
    if HOME is not None:
        try:
            path = HOME / "data" / "diagnostics.log"
            path.parent.mkdir(exist_ok=True)
            mode = "w" if path.exists() and path.stat().st_size >= 500000 else "a"
            with path.open(mode, encoding="utf8", errors="replace") as stream:
                stream.write(message + "\n")
        except OSError:
            pass
    if sys.stderr:
        try:
            print(message, file=sys.stderr, flush=True)
        except (OSError, ValueError):
            pass

class Astra(QWebEngineView):
    def __init__(self,preview=False):
        prepare_window()
        super().__init__()
        self.setWindowTitle(f"Astra Agent Command Centre · Orbit {VERSION}")
        self.setWindowIcon(QIcon(str(ROOT/"web/assets/astra.png")))
        self.setWindowFlags(Qt.Window|Qt.FramelessWindowHint|Qt.WindowSystemMenuHint|Qt.WindowMinMaxButtonsHint)
        self.setMinimumSize(530,440)
        self.was_max=False
        a=QApplication.primaryScreen().availableGeometry()
        self.resize(min(1672,int(a.width()*.94)),min(941,int(a.height()*.93)))
        self.move(a.center()-self.rect().center())
        self.profile=QWebEngineProfile(QApplication.instance())
        self.guard=LocalOnly(self.profile)
        self.profile.setUrlRequestInterceptor(self.guard)
        page=LocalPage(self.profile,self)
        # A profile must outlive its page, but not every subsequent window.
        page.destroyed.connect(self.profile.deleteLater)
        self.setPage(page)
        # Match the backing surface and the web page during exposure and restore.
        background = QColor("#09081e")
        palette = self.palette()
        for role in (QPalette.ColorRole.Window, QPalette.ColorRole.Base):
            palette.setColor(role, background)
        self.setPalette(palette)
        page.setBackgroundColor(background)
        self.setContextMenuPolicy(Qt.NoContextMenu)
        self.setAcceptDrops(False)
        for attr in ("LocalContentCanAccessRemoteUrls","JavascriptCanOpenWindows","PluginsEnabled","DnsPrefetchEnabled"):
            self.settings().setAttribute(getattr(QWebEngineSettings.WebAttribute,attr),False)
        self.settings().setAttribute(QWebEngineSettings.WebAttribute.JavascriptCanAccessClipboard,True)
        self.channel=QWebChannel(page)
        self.host=Host(self,preview)
        self.channel.registerObject("native",self.host)
        page.setWebChannel(self.channel)
        self.loadFinished.connect(self.loaded)
        self.renderProcessTerminated.connect(lambda reason,code:log(f"Renderer closed {reason} ({code})"))
        self.renderProcessTerminated.connect(lambda *_:self.host.dictation.cancel())
        self.loadStarted.connect(self.host.dictation.cancel)
        self.full=QShortcut(QKeySequence("F11"),self)
        self.full.activated.connect(lambda:self.host.control("full"))
        self.setUrl(QUrl.fromLocalFile(str(ROOT/"web"/"index.html")))

    def showEvent(self,event):
        super().showEvent(event)
        window_snap.enable(self)

    def nativeEvent(self,kind,message):
        handled=window_snap.event(self,message)
        if handled is not None:
            return handled
        return super().nativeEvent(kind,message)

    def hideEvent(self,event):
        window_snap.cancel(self)
        if hasattr(self, "host"):
            self.host.dictation.cancel()
        super().hideEvent(event)

    def loaded(self,ok):
        if not ok:
            log("The local interface failed to load. Check the web directory.")
    def changeEvent(self,event):
        super().changeEvent(event)
        if event.type()==QEvent.ActivationChange and not self.isActiveWindow() and hasattr(self,"host"):
            self.host.dictation.cancel()
        if event.type()==QEvent.WindowStateChange and hasattr(self,"host"):
            window_snap.cancel(self)
            if event.oldState() & Qt.WindowFullScreen and not self.isFullScreen():
                QTimer.singleShot(0, self, lambda: window_snap.enable(self))
            if self.isMinimized():self.host.dictation.cancel()
            self.host.visibility.emit(not self.isMinimized())
    def closeEvent(self,event):
        window_snap.cancel(self)
        self.page().setWebChannel(None)
        self.host.shutdown()
        super().closeEvent(event)
        self.deleteLater()

def report_error(etype,value,tb):
    log("".join(traceback.format_exception(etype,value,tb)))
    QMessageBox.critical(None,"Astra could not complete the operation",str(value)+"\nSee the diagnostics log in the Astra data folder.")

if __name__=="__main__":
    prepare_display()
    app=QApplication(sys.argv)
    app.setApplicationName("Astra Agent Command Centre")
    sys.excepthook=report_error
    window=Astra("--preview" in sys.argv)
    if "--verify-portable" in sys.argv:
        window.setAttribute(Qt.WA_DontShowOnScreen, True)
        window.resize(1540, 870)
    window.show()
    if "--verify-portable" in sys.argv:
        def verify():
            def finish(result):
                if not result: return
                (HOME/"data"/"portable-check.json").write_text(result,encoding="utf-8")
                window.grab().save(str(HOME/"data"/"portable-check.png"))
                window.close()
            window.page().runJavaScript('JSON.stringify(window.portableCheck)', finish)
        def start_check():
            window.page().runJavaScript("""
            (async()=>{
               let snap=await call("snapshot",{force:true});
               let joined=await call("join",{session:snap.session});
               if(!preview)togglePreview();
               window.portableCheck={session:snap.session,
                 join:joined.text.includes("AstraBridge.exe sessions") && joined.text.includes(snap.session),
                 agents:document.querySelectorAll("#active .agentRow").length,
                 selected:document.querySelector("#hero h2").textContent,
                 swatches:document.querySelectorAll(".ac-choice").length,
                 assets:Object.values(StellarArt.bodies).map(b=>b.img.naturalWidth)}
            })().catch(error=>{window.portableCheck={error:String(error)}})
            """)
        QTimer.singleShot(3200,window,start_check)
        for delay in (5700,7800,11000):
            QTimer.singleShot(delay, window, verify)
        QTimer.singleShot(17500,window,window.close)
    sys.exit(app.exec())

