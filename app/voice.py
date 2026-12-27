"""One opt-in local Windows recogniser per window. Results stay in the draft."""
import subprocess
from time import monotonic
from PySide6.QtCore import QObject, QProcess, QTimer


def check_speech(helper):
    """Recognise a phrase generated in memory, without opening an audio device."""
    try:
        result = subprocess.run([str(helper), "--self-test"], stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                creationflags=subprocess.CREATE_NO_WINDOW, timeout=15,
                                encoding="utf8", errors="replace", cwd=helper.parent)
    except (OSError, subprocess.TimeoutExpired):
        return "The local speech test could not finish. Try Windows voice typing with Win + H."
    lines = result.stdout.splitlines()
    if result.returncode == 0 and "READY" in lines and any(line.startswith("TEXT ") for line in lines):
        return "Local speech recognition passed. The microphone stayed off."
    error = next((x[6:] for x in lines if x.startswith('ERROR ')), "Local dictation is unavailable.")
    return error + " You can also focus a message and press Win + H for Windows voice typing."


class VoiceInput(QObject):
    def __init__(self, parent, helper, emit):
        super().__init__(parent)
        self.helper = helper
        self.emit = emit
        self.token = ""
        self.process = None
        self.timer = QTimer(self)
        self.timer.setSingleShot(True)
        self.timer.timeout.connect(self.cancel)
        self.idle = None
        self.idle_until = 0.0
        self.idle_timer = QTimer(self)
        self.idle_timer.setSingleShot(True)
        self.idle_timer.timeout.connect(self.release_idle)

    def start(self, token):
        if self.process:
            raise ValueError("Dictation is already running.")
        if not self.helper.is_file():
            raise ValueError("The optional Windows speech helper is missing. See the dictation steps in the README.")
        p = self.idle
        self.idle_timer.stop()
        if p is not None and (monotonic() >= self.idle_until or
                              p.state() != QProcess.ProcessState.Running):
            self.release_idle()
            p = None
        self.idle = None
        fresh = p is None
        if fresh:
            p = QProcess(self)
            p.setStandardErrorFile(QProcess.nullDevice())
            p.setWorkingDirectory(str(self.helper.parent))
            p.readyReadStandardOutput.connect(lambda: self.read(p))
            p.finished.connect(lambda code, status: self.finish(p, code))
            p.errorOccurred.connect(lambda error: self.finish(p, -1)
                if error == QProcess.ProcessError.FailedToStart else None)
        self.token = token
        self.process = p
        self.failed = self.stopping = False
        self.timer.start(67000)
        try:
            if fresh:
                self.launch(p)
            elif p.write(b"START\n") != 6:
                raise RuntimeError("The previous recogniser closed. Please start dictation again.")
        except Exception:
            # A synchronous launch error will not necessarily emit finished().
            # The request itself reports the failure. A second cancellation
            # notification would make the editor discard that error.
            self.clear(p, event=None)
            raise

    def launch(self, process):
        process.start(str(self.helper), ["--session"])

    def read(self, p):
        while p is self.process and p.canReadLine():
            line = bytes(p.readLine()).decode("utf8", "replace").strip()
            event, _, text = line.partition(" ")
            if event == "IDLE" and self.stopping and not self.failed:
                # This event follows detachment of the microphone. Reuse the
                # loaded grammar only after another explicit start request.
                self.idle = p
                self.idle_until = monotonic() + 12
                self.idle_timer.start(12000)
                self.clear(p)
                return
            if event == "ERROR":
                self.failed = True
            if event == "LEVEL" and text.isascii() and text.isdigit() and len(text) <= 3:
                self.emit(self.token, event, str(min(int(text), 100)))
            elif event in {"READY", "PARTIAL", "TEXT", "REVIEW", "ERROR"}:
                self.emit(self.token, event, text[:64000])

    def finish(self, p, code):
        if self.process is p:
            self.read(p)
        if self.idle is p:
            self.idle_timer.stop()
            self.idle = None
            p.deleteLater()
            return
        if self.process is not p:
            p.deleteLater()
            return
        if code and not self.failed:
            self.emit(self.token, "ERROR", "Could not use Windows speech recognition. Check your English speech and microphone settings.")
        self.clear(p)

    def clear(self, p, event="END"):
        if self.process is not p:
            return
        self.timer.stop()
        self.process = None
        old, self.token = self.token, ""
        # A kill completes asynchronously. The finished signal owns disposal,
        # so switching chats never waits on a slow Windows process.
        if p is not self.idle:
            self.dispose(p)
        if event:
            self.emit(old, event, "")

    def stop(self):
        if self.process is not None and not self.stopping:
            self.stopping = True
            if self.process.write(b"STOP\n") != 5:
                self.cancel()
                return
            self.timer.start(3000)

    @staticmethod
    def dispose(p):
        if p.state() == QProcess.ProcessState.NotRunning:
            p.deleteLater()
        else:
            p.kill()

    def release_idle(self):
        self.idle_timer.stop()
        if self.idle is not None:
            p, self.idle = self.idle, None
            self.dispose(p)

    def cancel(self):
        self.release_idle()
        if self.process is not None:
            self.clear(self.process, "CANCEL")

