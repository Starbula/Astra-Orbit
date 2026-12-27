"""Offscreen gesture and disconnect checks on a disposable conversation."""
import json
from verify_support import d, delay, js, shutdown, start, Qt, root, sync
from PySide6.QtTest import QTest
from PySide6.QtCore import QPoint
out=root/'captures';out.mkdir(exist_ok=True)
def click(x,y):
    QTest.mouseClick(view.focusProxy() or view, Qt.LeftButton,Qt.NoModifier,QPoint(round(x),round(y)))
    delay(220)
def button(sel):
    click(*js("const t=$("+json.dumps(sel)+").getBoundingClientRect();return [t.x+t.width/2,t.y+t.height/2]"))
def star():
    click(*js("const t=$('#universe').getBoundingClientRect();return [t.x+t.width/2,t.y+t.height*.465]"))
def shot(name):
    view.grab().save(str(out/(name+'.png')))
d('register',id='primary',name='Astra',role='Coordinator',creature='astra',status='working',task='Checking star gestures',mood='happy',reason='Testing the new gestures.')
d('register',id='test',name='Verification',parent='primary',role='Tester',creature='sage',status='working',task='Checking the sleeping expression',mood='curious',reason='Looking for closed eyes.')
view = start()
try:
    js("""const f=StellarArt.render;window.observed={};
       StellarArt.render=function(c,s,...args){if(c.canvas.id==='universe')observed[s.id]=[s.current,s.pose[0],s.pose[1],s.blink];return f(c,s,...args)}""")
    delay(1450)
    choices = {
        "positive": dict(pat="grateful", highfive="triumphant", hug="affectionate",
                         cheer="joyful", blanket="sleepy", cocoa="content", medal="proud", wish="hopeful"),
        "negative": dict(poke="startled", zap="annoyed", splash="surprised", storm="nervous",
                         freeze="uneasy", boo="startled", gust="confused", flick="frustrated"),
        "magic": dict(kite="delighted", balloon="joyful", pinwheel="curious", fireflies="awestruck",
                      glider="excited", butterfly="bashful", juggle="playful", rainbow="inspired", rabbit="astonished"),
        "play": dict(dust="awestruck", tickle="giggly", flower="bashful", spin="playful",
                     bounce="excited", boop="surprised", crown="proud", aurora="inspired",
                     meteor="astonished", bubbles="amused", moon="dreamy"),
    }
    for key, module in [('toys','StarToys'),('nature','StarNature')]:
        choices[key] = js("return Object.fromEntries(Object.entries("+module+".options).map(([k,v])=>[k,v[1]]))")
        assert len(choices[key]) == 12
    assert js("return document.querySelectorAll('[data-gesture]').length")==60
    for group, options in choices.items():
      score = 1 if group == 'positive' else 0
      for index,(kind,mood) in enumerate(options.items()):
        button('#gestureToggle')
        assert js("return !$('#gestures').hidden")
        if not index:
            button('[data-category="'+group+'"]')
            visible = js("return Array.from(document.querySelectorAll('[data-gesture]')).filter(b=>b.offsetWidth).map(b=>b.dataset.gesture)")
            assert sorted(visible)==sorted(options), visible
            delay(230)
            assert js("return $('#toast').hidden")
            shot(group+'16')
        button('[data-gesture="'+kind+'"]')
        star();delay(190)
        result=js("return [selected,agent('primary').rapport.score,state.messages.length,observed.primary[0],$('#toast').textContent]")
        print(kind,ascii(result))
        assert result[:4]==[None,score,0,mood]
        if kind in ('blanket','cocoa','boo','storm','wish'):shot(kind+'15')
    # Use a real right-button event. Native Qt context menu handling can
    # otherwise swallow the browser event even though a JS test passes.
    coords=js("const t=$('#universe').getBoundingClientRect();return [t.x+t.width/2,t.y+t.height*.465]")
    QTest.mouseClick(view.focusProxy() or view, Qt.RightButton, Qt.NoModifier, QPoint(*map(round,coords)))
    delay(320)
    assert js("return !$('#gestures').hidden && !$('#starActions').hidden && $('#gestures strong').textContent.includes('Astra')")
    button('[data-category="positive"]')
    button('[data-gesture="pat"]')
    assert js("return $('#gestures').hidden && observed.primary[0]==='grateful' && selected===null")
    print("PASS right-click directly targets a star")
    star()
    assert js("return selected==='primary'")
    js("select(null)");delay(420)
    d('disconnect',id='test',text='Closing the test')
    sync();delay(350);shot('asleep15')
    result=js("return observed.test")
    print('Disconnect',result)
    assert result==['resting',0,0,0]
    d('complete',id='primary',text='Finished')
    sync();delay(330)
    assert js("return observed.primary[0]==='resting' && $('#gestureToggle').hidden")
    print('PASS star gestures, daily limits, regular chat click and closed eyes')
finally:
    shutdown()
