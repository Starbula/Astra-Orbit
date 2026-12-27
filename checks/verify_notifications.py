"""Only messages for the user may alert or light up the swarm conversation."""
from verify_support import d, js, shutdown, start, sync

d("register", id="lead", name="Lead", task="Check team notifications", status="working")
d("register", id="peer", parent="lead", name="Peer", task="Check receipts", status="working")
view = start()
try:
    js("""window.alerts=[];
          const real=host.control;
          host.control=action=>action==='attention'?alerts.push(action):real(action);""")
    question = d("send", sender="@user", targets=["lead", "peer"], group=True, text="Test the board")["id"]
    answer = d("send", sender="lead", targets=["@user", "peer"], group=True, reply=question,
               text="Reply to the user")["id"]
    sync()
    assert js("return state.unread===1 && agent('lead').newGroup===1 && alerts.length===1")
    d("read", id="@swarm", ids=[answer])
    sync()
    assert js("return state.unread===0 && agent('lead').newGroup===0")
    peer = d("send", sender="peer", targets=["lead", "@user"], group=True, reply=answer,
             text="Reply for the lead")["id"]
    d("send", sender="lead", targets=["peer"], reply=peer, text="Internal follow-up")
    sync()
    values = js("return [state.unread,agent('peer').newGroup,alerts.length,!!$('#swarm .unread')]")
    assert values == [0,0,1,False], values
    js("select('@swarm')")
    assert js("""return $('.ac-thread').textContent.includes('Reply to the user')&&
                 !$('.ac-thread').textContent.includes('Reply for the lead')""")
    js("openBoard()")
    assert js("""return $('#boardList').textContent.includes('Reply for the lead')&&
                 $('#boardList').textContent.includes('Internal follow-up')""")
    assert js("return $('#boardToggle small').textContent==='4'")
    d("send", sender="peer", targets=["@user"], group=True, reply=question, text="New user reply")
    sync()
    assert js("return state.unread===1 && agent('peer').newGroup===1 && alerts.length===2")
    print("PASS peer replies stay on Team board. Direct group replies alert Entire swarm once.")
finally:
    shutdown()
