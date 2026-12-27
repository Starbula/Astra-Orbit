"""Exercise genuine typing dispatch on a temporary, offscreen Team board."""
from verify_support import d, delay, js, join, shutdown, start, sync, wait_for


def line():
    sync()
    return js("const t=$('#boardTyping'); return t.hidden?'':t.textContent")


def check():
    join("Release the star map")
    d("settings", settings={"bubbles":False, "notifications":False,"display":"You"})
    for key,worker,star in (("ui","Interface","echo"), ("qa","Verification","sage")):
        d("register", id=key, name=worker, status="working", parent="primary", creature=star)
    task=d("send",sender="primary",targets=["ui","qa"],text="Can you check the map?")["id"]
    private=d("send",targets=["ui"],text="Private note")["id"]
    d("typing",id="ui",reply=private)
    start()
    js("openBoard()")
    assert not line()
    assert js("return !$('#boardList').textContent.includes('Private note')")
    d("typing",id="ui",reply=task,board=True)
    d("typing",id="qa",reply=task,board=True)
    assert line()=="Interface and Verification are typing"
    assert js("return $$('#boardTyping i b').length===3 && $('#boardTyping').offsetHeight>0")
    assert js("""return matchMedia('(prefers-reduced-motion:reduce)').matches ||
        getComputedStyle($('#boardTyping b')).animationName==='boardWriting'""")
    d("settings",settings={"reduced":True})
    assert line()=="Interface and Verification are typing"
    assert js("return getComputedStyle($('#boardTyping b')).animationName==='none'")
    js("$('#allBoards').click()")
    assert js("return $('#boardTyping').hidden && !$('#boardTyping').textContent")
    js("$('#goLive').click()")
    d("send",sender="ui",targets=["primary"],text="The labels fit.",reply=task)
    assert line()=="Verification is typing"
    js("select('qa')")
    assert js("return !$('.ac-typing').textContent && $('#boardTyping').hidden")
    js("openBoard()")
    assert line()=="Verification is typing"
    # Confirm the browser clears even without a new store revision.
    js("agent('qa').typing_until=Date.now()/1000+.15; TeamBoard.refresh()")
    wait_for("$('#boardTyping').hidden",timeout=2)
    d("send",sender="qa",targets=["primary"],reply=task,text="All routes passed.")
    assert not line()
    group=d("send",targets=["qa"],group=True,text="One more check?")["id"]
    d("typing",id="qa",reply=group)
    assert line()=="Verification is typing"
    d("disconnect",id="qa",text="Done.")
    assert not line()
    print("PASS peer typing, separate replies, animated and static dots, hiding, expiry, DMs and group")


if __name__=="__main__":
    try:
        check()
    finally:
        shutdown()
