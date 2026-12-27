"""No microphone. Check actual composer events with a disposable local test process."""
import sys
from pathlib import Path
from verify_support import d, delay, js, shutdown, start, Qt, root
from PySide6.QtTest import QTest
from PySide6.QtCore import QPoint
from voice import VoiceInput
out=root/'captures';out.mkdir(exist_ok=True)
def fake(self,p):
    # Do not start the microphone or read user data. Wait for the stop command.
    p.start(sys.executable,['-B','-u','-c',"import sys; print('READY'); print('TEXT This is a test'); input(); print('TEXT message.')"])
VoiceInput.launch=fake
def click(selector):
    coords=js("const b=$('"+selector+"').getBoundingClientRect();return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]")
    QTest.mouseClick(view.focusProxy() or view,Qt.LeftButton,Qt.NoModifier,QPoint(*coords));delay(430)
d('register',id='primary',name='Astra',role='Coordinator',task='Check conversation controls',status='working',creature='astra',mood='concerned',reason='Checking the local speech recogniser.',public_summary='I am checking how to dictate a message without sending it.')
view = start()
try:
    view.host.dictation.helper = Path(sys.executable)  # Same executable as fake() above.
    view.isActiveWindow=lambda:True
    delay(2360)
    assert js("return !$('#thought').hidden && !!$('.rowState svg.moodMark')")
    assert js("return Object.keys(StellarArt.poses).every(m=>StellarArt.moodMark(m).path instanceof Path2D)")
    view.grab().save(str(out/'bubble13.png'))
    click('#thought')
    assert js("return !$('#thought').hidden && $('#thought span').textContent.includes('dictate')")
    print('Bubble target',js("return [selected,tab,!!$('.ac-mic'),!!$('#hero svg.moodMark')]"))
    assert js("return selected==='primary'&&tab==='chat'&&!!$('#hero svg.moodMark')")
    js("$('.ac-input').value='Hi. ';$('.ac-input').dispatchEvent(new Event('input'))")
    click('.ac-mic')
    print('Draft',js("return [$('.ac-input').value,$('.ac-send').disabled,$('.ac-dictating').innerText,$('#toast').textContent]"))
    assert js("return $('.ac-input').value==='Hi. This is a test'&&!$('.ac-send').disabled")
    view.grab().save(str(out/'voice13.png'))
    click('.ac-stop')
    assert js("return $('.ac-input').value==='Hi. This is a test message.'&&!$('.ac-send').disabled&&state.messages.length===0")
    click('.ac-mic')
    key=view.host.dictation.token
    assert key
    js("select('@swarm')")
    delay(180)
    view.host.voice.emit(key,'TEXT','late words')
    delay(140)
    assert not view.host.dictation.token
    assert js("return $('.ac-input').value===''&&state.messages.length===0")
    js("settings();$('.toneExamples').open=true")
    delay(180)
    assert js("return $$('.toneExamples b').length===6")
    view.grab().save(str(out/'tone13.png'))
    print('PASS 64 mood icons, click bubble, start, draft, stop, no send, stale result, six tones')
finally:
    shutdown()

