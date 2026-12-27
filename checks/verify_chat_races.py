"""Force delayed composer callbacks. No microphone, user files or clipboard data."""
from pathlib import Path
import sys
from verify_support import start, js, delay, shutdown, wait_for, Qt
from PySide6.QtTest import QTest
from voice import VoiceInput


def composer_checks(view):
    # Mount the real chat module in its own container. All I/O below is fake.
    js("""
      const area=document.createElement('div');
      area.style='position:fixed;inset:0;z-index:1000';
      document.body.append(area);
      const primary={id:'p',name:'P',board:'one',status:'working'};
      const snapshot={session:'scratch',agents:[primary],boards:[{id:'one'}],
        messages:[{id:1,sender:'p',targets:['@user'],board:'one',text:'Question'}]};
      const get=css=>area.querySelector(css);
      const mock=window.mock={sent:[],errors:[],get,
        show(id='p',board='one'){
          const agent={...primary,id,board};
          Chat.render(area,{snapshot,agent,pickFile:()=>new Promise(ok=>mock.file=ok),
            send:data=>new Promise((ok,fail)=>{mock.sent.push(data);mock.done=ok;mock.fail=fail}),
            toast:text=>mock.errors.push(text)});
        },
        edit(text){
          const f=get('.ac-input');f.value=text;f.dispatchEvent(new Event('input'));
        },
        speech(kind,text=''){Chat.voice(mock.token,kind,text)}
      };
      const original=call;
      call=(op,data)=>{
        if(op==='paste')return new Promise(ok=>mock.paste=ok);
        if(op==='composing')return Promise.resolve();
        if(op==='voice'){mock.token=data.token;return Promise.resolve()}
        return original(op,data);
      };
      mock.show();
    """)
    failures=[]

    def check(expr, label):
        result=js("const {get}=mock;return Boolean("+expr+")")
        if not result:
            failures.append(label)
        print("PASS" if result else "FAIL", label)

    def key(selector, code, modifier=Qt.NoModifier):
        js(f"mock.get('{selector}').focus()")
        QTest.keyClick(view.focusProxy() or view, code, modifier)

    # Change conversations and edit the reopened draft before the old paste returns.
    js("mock.edit('initial');mock.get('.ac-input').addEventListener('keydown',e=>e.preventDefault())")
    key('.ac-input', Qt.Key_V, Qt.ControlModifier)
    wait_for("!!mock.paste")
    js("mock.show('other');mock.show();mock.edit('replacement');mock.paste({text:'late'})")
    js("mock.show('other');mock.show()")
    check("get('.ac-input').value==='replacement'", "late paste cannot replace a reopened draft")

    js("mock.edit('posted');mock.get('.ac-send').click();mock.get('[title=Reply]').click();mock.done({})")
    check("get('.ac-draft-reply')&&get('.ac-input').value===''", "new reply retained after send")
    js("mock.edit('message');mock.get('.ac-send').click();mock.edit('new edit');mock.done({})")
    check("get('.ac-input').value==='new edit'", "late send cannot erase newer input")
    js("mock.edit('try again');mock.get('.ac-send').click();mock.show('other');mock.errors=[];mock.fail(Error('late failure'))")
    check("!mock.errors.length&&!get('.ac-input').value", "send failure stays with originating chat")
    js("mock.show()")
    check("get('.ac-input').value==='try again'&&get('.ac-editor').innerText.includes('late failure')",
          "failed draft retains its error when reopened")
    js("mock.show('p','two')")
    check("!get('.ac-input').value&&!get('.ac-draft-reply')", "same worker, fresh run")
    js("mock.get('.ac-clip').click();mock.show('other');mock.show('p','two');mock.file({name:'example',path:'example'})")
    check("!!get('.ac-file-bar')", "pending attachment appears in its reopened conversation")

    for index, outcome in enumerate(['unfinished','failed','review','cancel','corrected','sent']):
        js(f"mock.show('speech{index}');mock.edit('Text. ');mock.sent=[];mock.token=mock.done=null")
        key('.ac-mic', Qt.Key_Space)
        wait_for("!!mock.token")
        js("mock.speech('READY');mock.speech('PARTIAL','one')")
        if outcome=='corrected':
            js("mock.edit('Revision')")
        else:
            js("mock.get('.ac-send').click()")
        if outcome=='failed':
            js("mock.speech('ERROR','failed')")
        if outcome=='cancel':
            js("mock.speech('CANCEL')")
        if outcome=='review':
            js("mock.speech('REVIEW','uncertain')")
        elif outcome!='unfinished':
            js("mock.speech('TEXT','final words')")
        js("mock.speech('END');mock.speech('END');mock.done?.({})")
        expected={'sent':'','corrected':'Revision','review':'Text. uncertain'}.get(outcome,'Text. one')
        count=int(outcome=='sent')
        check(f"mock.sent.length==={count}&&get('.ac-input').value==='{expected}'&&!get('.ac-send').disabled",
              "dictation "+outcome)
    return failures


def host_checks():
    # A synchronous start error must not leave a token or watchdog behind.
    class Unavailable(VoiceInput):
        def launch(self, process):
            raise OSError("Unavailable")

    emitted=[]
    voice=Unavailable(None, Path(sys.executable), lambda *args: emitted.append(args))
    try:
        voice.start("51")
    except OSError:
        pass
    try:
        if emitted or voice.process or voice.token or voice.timer.isActive():
            return ["failed voice launch left stale state or sent a misleading cancellation"]
        print("PASS failed voice start leaves no process, timer or stale event")
        return []
    finally:
        voice.cancel()
        delay(20)


if __name__=='__main__':
    view=start()
    try:
        errors=composer_checks(view)+host_checks()
        assert not errors, errors
    finally:
        shutdown()
