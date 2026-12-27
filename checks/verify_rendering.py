"""Resize between frames. The visible canvas must keep the last complete sky."""
from verify_support import d, delay, js, shutdown, start, sync, wait_for


def dimensions():
    return js("const c=$('#universe');return [c.width,c.height]")


try:
    d("register", id="primary", name="Display", status="working", task="Resize the window")
    window = start()
    wait_for("$('#universe').width>300")
    delay(230)
    js("Cosmos.suspend(true);window.previousUser=$('#user').firstElementChild")
    before = dimensions()
    window.resize(1150, 715)
    delay(200)
    assert dimensions() == before, "Canvas was erased before a new frame could be drawn"
    js("Cosmos.suspend(false)")
    wait_for("$('#universe').width !== " + str(before[0]))
    wait_for("""(()=>{const c=$('#universe'),b=c.getBoundingClientRect();
      return Math.abs(c.width-b.width*Math.min(Math.max(1,devicePixelRatio),2))<2 && Math.abs(c.height-b.height*Math.min(Math.max(1,devicePixelRatio),2))<2})()""")
    d("log", id="primary", type="progress", text="Window changed size")
    sync()
    assert js("return previousUser === $('#user').firstElementChild"), "Profile picture unnecessarily replaced"
    js("settings()")
    assert js("""const credit = $('#dialog .creatorCredit');
      return credit && credit.getClientRects().length > 0 && credit.innerText.includes(bootInfo.version)
        && credit.innerText.includes('Created by Starbula')"""), "Missing Settings credit"
    assert js("""return !!document.querySelector('[data-field="softwareRendering"]')""")
    print("PASS retained frame during resize, resumed drawing, stable profile, Settings credit, software mode control")
finally:
    shutdown()
