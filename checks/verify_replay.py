"""The Universe switch still works after removing the in-app demo player."""
from verify_support import js, start, delay, shutdown

view=start()
try:
    before=js("return [state.agents.length,state.messages.length,state.events.length]")
    for width,height in [(1240,780),(850,600),(1580,925)]:
        view.resize(width,height)
        delay(130)
        assert js("""
        const f=$('#skySwitch').getBoundingClientRect();
        return f.width>0 && f.left>$('#caption').getBoundingClientRect().right &&
          !$('#playBreaks,#breakFilm,#breakScreen,#chapters') &&
          !$$('#sky button').some(el=>/play demo/i.test(el.textContent+' '+el.ariaLabel));
        """),width
        js("$('#skySwitch').click()")
        assert js("""return $('#frame').classList.contains('immersive') &&
            $('#skySwitch span').textContent==='Show panels' &&
            !$('#sky video,#playBreaks') && $('#shade').hidden && $('#universe').width>0""")
        js("$('#skySwitch').click()")
        assert js("return !$('#frame').classList.contains('immersive')")
    js("window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,shiftKey:true,code:'KeyU'}))")
    assert js("return $('#frame').classList.contains('immersive')")
    js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
    assert js("return !$('#frame').classList.contains('immersive')")
    assert js("return [state.agents.length,state.messages.length,state.events.length]")==before
    print('PASS no demo control, Universe switch at three sizes, keyboard shortcuts, unchanged roster and history')
    print('Icon bounds',js("""
      const holder=document.createElement('div');document.body.append(holder);
      holder.innerHTML=eventHeader({type:'work_bubble',time:Date.now()/1000},'Work bubble')+'</article>';
      const bounds=holder.querySelector('path').getBBox();holder.remove();
      if(bounds.x<1||bounds.y<1||bounds.x+bounds.width>23||bounds.y+bounds.height>23)throw Error('Clipped activity icon');
      return [bounds.x,bounds.y,bounds.width,bounds.height]
    """))
finally:
    shutdown()
