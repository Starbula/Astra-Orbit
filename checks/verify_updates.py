"""Exercise team board updates and replies in a disposable, offscreen dashboard."""

import json
from verify_support import d, delay, js, shutdown, start, end, join, root, sync

def setup(task):
    join(task)
    d("register", id="peer", name="Review", role="Reviewer", task="Check search",
      status="working", parent="primary", creature="sage")

def bubble(worker, text):
    started = next(a["started"] for a in d("snapshot")["agents"] if a["id"] == worker)
    assert d("bubble_shown", id=worker, started=started, text=text)["saved"]

def send(sender, recipient, text, reply=None):
    return d("send", sender=sender, targets=[recipient], text=text, reply=reply)["id"]

def counts(messages, updates):
    assert js("return [parseInt($('#boardCount').textContent),$('#boardUpdates').hidden?0:parseInt($('#boardUpdates').textContent)]") == [messages, updates]
    assert js("return [$$('#boardList [data-message]').length,$$('#boardList [data-update]').length]") == [messages, updates]

def search(text):
    js(f"$('#boardSearch').value={json.dumps(text)};$('#boardSearch').oninput()")

d("settings", settings={"bubbles":False})
setup("Earlier check")
bubble("peer", "I checked the old filter.")
send("@user", "peer", "Private archive note")
send("primary", "peer", "Check the old search box.")
d("complete", id="peer", text="Done")
end()
setup("Search and saved messages")
first = send("primary", "peer", "Does search include saved work updates?")
bubble("peer", "I am checking both saved and live results.")
bubble("peer", "I am   checking both saved and live results.")
second = send("peer", "primary", "Yes. Both show up in search.", first)
bubble("peer", "Yes. Both show up in search.")
send("primary", "peer", "Can you check the filter too?", second)
bubble("primary", "I am checking the message count.")
send("peer", "primary", "You can also search by name.", first)
private = send("@user", "peer", "Please check the spelling too.")
d("send", sender="peer", targets=["@user","primary"], group=True, text="The next check is ready.", reply=private)

view = start()
try:
    group=d('send', sender='@user',targets=['peer','primary'],group=True,text='Please check both controls.')['id']
    d('typing',id='peer',reply=group)
    sync()
    js("openBoard()")
    assert js("return !$('#boardTyping').hidden&&$('#boardTyping').textContent.includes('Review is typing')")
    d('typing',id='primary',reply=group)
    sync()
    assert js("return $('#boardTyping').textContent.includes('are typing')")
    counts(6,2)
    assert js("return $('#boardToggle small').textContent==='6'&&$('#boardHistory .runChild small').textContent==='1'")
    assert js("return $$('#boardList .quotedPost').length===3&&$$('#boardList .isReply .audience').every(n=>n.textContent.includes('replied to'))")
    assert js("return !$('#boardList').textContent.includes('spelling')&&!$('#boardList').textContent.includes('old filter')")
    assert js("return !$('#boardList .boardUpdate :is(.receipt,.quotedPost,.jumpParent)')&&$$('#boardList .boardUpdate').every(e=>e.innerText.includes('Work update'))")
    delay(420)
    js("$('#boardList').scrollTop=0")
    delay(730)
    captures=root/"captures"
    captures.mkdir(exist_ok=True)
    assert js("return $$('.boardUpdate').every(e=>e.querySelector('.teamFace [data-avatar]') && e.scrollWidth<=e.clientWidth+1)")
    assert view.grab().save(str(captures/"boardUpdates.png"))
    js("$('#boardList .quotedPost').click()")
    assert js(f"return +$('#boardList .found').dataset.message==={first}")
    search("both saved")
    counts(0,1)
    search("name")
    counts(1,0)
    js("$('#boardList .quotedPost').click()")
    assert js(f"return +$('#boardList .found').dataset.message==={first}")
    js("$('#boardWho').value='peer';$('#boardWho').onchange()")
    counts(6,1)
    js("$('#boardWho').value='';$('#boardWho').onchange()")
    counts(6,2)
    print("PASS isolated updates, deduplication, original counts, reply links, search and participant filter")

    js("$('#boardHistory .runEntry').click();$('#boardHistory .runChild').click()")
    counts(1,1)
    assert js("return $('#boardList').textContent.includes('old filter')&&!$('#boardList').textContent.includes('live results')")
    js("$$('#boardHistory .runChild')[1].click()")
    counts(1,0)
    assert js("return $('#boardState').textContent==='Private history'&&$('#boardList').textContent.includes('Private archive note')&&!$('#boardList').textContent.includes('old filter')")
    js("$('#goLive').click();$('#allBoards').click()")
    assert js("return $$('.folderTotal').map(e=>e.textContent)") == ["6 messages","1 message"]
    js("$('#goLive').click()")
    bubble("peer", "Search handles <b>plain text</b> safely.")
    sync()
    counts(6,3)
    assert js("return !$('.boardUpdate b')&&$('#boardList').textContent.includes('<b>plain text</b>')")
    js("""const e=state.bubbleHistory.at(-1);
          state.bubbleHistory.push({...e,id:98765,board:null,text:'No run'},
                                  {...e,id:98766,source:'other',text:'Unknown source'});
          TeamBoard.refresh(true)""")
    counts(6,3)
    print("PASS reused workers, separate private history, original folder totals, live refresh and text safety")
finally:
    shutdown()
