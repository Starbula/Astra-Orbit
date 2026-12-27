"""Offscreen live dictation test. No microphone, network or user database."""
from time import monotonic

import sys
import json
from pathlib import Path
from verify_support import d, delay, js, shutdown, start, Qt, root
from PySide6.QtTest import QTest
from PySide6.QtCore import QPoint
from voice import VoiceInput

# The driver advances the fake recogniser only after observing each draft.
# Hold the final result briefly so double-click and finishing states are testable.
STREAM = """
import sys, time
print('READY')
print('LEVEL 0')
print('PARTIAL one')
for command in sys.stdin:
    if command.strip() == 'MORE':
        for level in (4,9,22,44,59,23,14,10,22,56,85,61,37,19,14,8,4,
                      0,0,5,14,33,50,37,20,8,13,19,47,76,53,28,15,6,8,
                      24,30,49,87,43,23,11,8,3,6,20,32,47,71,80,61,38):
            print('LEVEL', level)
        print('LEVEL 100')
        print('PARTIAL one two')
    elif command.strip() == 'STOP':
        time.sleep(.55)
        print('TEXT one two three')
        break
"""

def launch(self, process):
    process.start(sys.executable, ["-I", "-B", "-u", "-c", STREAM])

VoiceInput.launch = launch

def check(expr, label, timeout=4):
    end = monotonic() + timeout
    while monotonic() < end:
        if js("return " + expr):
            return
        delay(40)
    state = js("""return [selected,$('.ac-input')?.value,$('.ac-mic')?.getAttribute('aria-pressed'),
                 $('.ac-wave')?.dataset.level,$('.ac-send')?.disabled,$('.ac-voice-error')?.textContent,
                 $('#toast')?.textContent,state.messages.length]""")
    raise AssertionError(f"{label} failed: {state}")

def click(css):
    coords = js(f"""const b=$('{css}').getBoundingClientRect();
                    return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]""")
    assert coords, css
    QTest.mouseClick(view.focusProxy() or view, Qt.LeftButton, Qt.NoModifier, QPoint(*coords))

def set_text(text):
    js(f"""const field=$('.ac-input');field.value={json.dumps(text)};
          field.dispatchEvent(new Event('input'));field.focus()""")

def wave_image():
    # Offscreen Chromium can draw a frame later than the DOM notification.
    delay(760)
    bounds = js("""const w=$('.ac-wave'),b=w.getBoundingClientRect();
        return [b.x,b.y,b.width,b.height].map(Math.round)""")
    assert bounds and min(bounds[2:]) > 0, "Waveform has no visible area"
    screen = view.grab()
    return screen.copy(*(round(v*screen.devicePixelRatio()) for v in bounds)).toImage()

def record(prefix, capture=False):
    set_text(prefix)
    click(".ac-mic")
    check(f"$('.ac-input').value==={json.dumps(prefix+'one')}", "first partial")
    check("$('.ac-wave')?.dataset.level==='0'&&!$('.ac-send').disabled", "zero level and active Send")
    if capture:
        low = wave_image()
    assert view.host.dictation.process.write(b"MORE\n") > 0
    check(f"$('.ac-input').value==={json.dumps(prefix+'one two')}", "partial replaces previous words")
    check("$('.ac-wave')?.dataset.level==='100'&&!$('.ac-send').disabled", "full microphone level")
    if capture:
        high = wave_image()
        assert js("return [...$('.ac-wave').children].filter(e=>e.offsetHeight>1).length>30 || $('#frame').classList.contains('still') || matchMedia('(prefers-reduced-motion:reduce)').matches")
        assert high != low, "Changing the level did not alter the visible waveform"
        out = root / "captures"
        out.mkdir(exist_ok=True)
        assert view.grab().save(str(out / "liveDictation.png"))
    return view.host.dictation.token

def messages():
    return d("snapshot")["messages"]

d("register", id="primary", name="Astra", role="Coordinator", task="Check live dictation",
  status="working", creature="astra", mood="focused", reason="Checking voice drafts.")
view = start()
try:
    view.isActiveWindow = lambda: True
    # The launch stub is installed before the dashboard starts. Supply a valid
    # file path so this check also works in a source tree without the speech EXE.
    view.host.dictation.helper = Path(sys.executable)
    js("select('primary','chat')")
    check("selected==='primary'&&!!$('.ac-mic')", "open private chat")
    set_text("Burst. ")
    click(".ac-mic")
    check("$('.ac-input').value==='Burst. one'", "first preview before burst")
    token = json.dumps(view.host.dictation.token)
    # Deliver many revisions synchronously, just as a busy Qt event loop can.
    # A final result supersedes the batch, even before the next display frame.
    writes = js("""
        const token = """ + token + """;
        const input=$('.ac-input');
        let writes=0;
        const replace = input.setRangeText;
        input.setRangeText = function(...args){writes++;return replace.apply(this,args)};
        try {
            for(let i=0;i<150;i++) Chat.voice(token,'PARTIAL','temporary '+i);
            Chat.voice(token,'TEXT','first phrase');
            Chat.voice(token,'PARTIAL','last');
            Chat.voice(token,'PARTIAL','last partial');
            Chat.voice(token,'TEXT','last phrase');
            return writes;
        } finally { delete input.setRangeText }
    """)
    assert writes <= 3, f"Rewrote text {writes} times during one burst"
    delay(130)
    assert js("return $('.ac-input').value==='Burst. first phrase last phrase'")
    js("for(let i=0;i<70;i++) Chat.voice(" + token + ",'PARTIAL','trial '+i)")
    check("$('.ac-input').value==='Burst. first phrase last phrase trial 69'", "latest preview")
    js("""
        const token = """ + token + """;
        Chat.voice(token,'PARTIAL','must be discarded');
        const field=$('.ac-input');
        field.value='Corrected by hand';
        field.dispatchEvent(new Event('input'))
    """)
    check("$('.ac-mic').getAttribute('aria-pressed')==='false'", "manual cancellation")
    delay(150)
    assert js("return $('.ac-input').value==='Corrected by hand'")
    assert not messages()
    print(f"PASS burst of 152 previews and two finals used {writes} edits, manual correction won")

    record("Check. ", capture=True)
    assert not messages()
    click(".ac-stop")
    check("$('.ac-send').disabled", "finishing after Stop")
    check("$('.ac-input').value==='Check. one two three'&&!$('.ac-send').disabled", "review final draft")
    assert not messages() and not view.host.dictation.token
    print("PASS live partial replacement, waveform level and pixels, Stop kept final draft")

    record("Send. ")
    click(".ac-send")
    check("$('.ac-send').disabled", "finishing after Send")
    click(".ac-send")
    assert not messages(), "Sent before the final words arrived"
    check("state.messages.length===1&&$('.ac-input').value===''", "final words sent once")
    delay(250)
    posted = messages()
    assert len(posted) == 1 and posted[0]["text"] == "Send. one two three"
    assert posted[0]["targets"] == ["primary"] and not posted[0]["group"]
    print("PASS active Send waited for the final words and posted exactly once")

    for finishing in (False, True):
        token = record("Private. ")
        assert token
        if finishing:
            click(".ac-send")
            check("$('.ac-send').disabled", "switch while finishing")
        js("select('@swarm')")
        check("selected==='@swarm'&&$('.ac-input')?.value===''", "empty group draft")
        set_text("Group draft")
        delay(130)
        assert not view.host.dictation.token
        for event, text in (("PARTIAL", "late preview"), ("TEXT", "late words"), ("END", "")):
            view.host.voice.emit(token, event, text)
        delay(690)
        assert js("return $('.ac-input').value==='Group draft'&&state.messages.length===1")
        assert messages() == posted, "Chat switch leaked an in-flight send"
        set_text("")
        js("select('primary','chat')")
        check("selected==='primary'&&$('.ac-input')?.value.startsWith('Private.')", "private draft retained")
        assert js("return !$('.ac-input').value.includes('late')&&!$('.ac-send').disabled")
    print("PASS switch while recording and while Send finishes, stale words ignored, drafts isolated")
finally:
    shutdown()
