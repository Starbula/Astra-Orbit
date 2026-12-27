"""Check narrow layouts, in-place image refreshes and optional offline figures."""
from verify_support import d, js, start, shutdown, wait_for, delay, sync, root
out=root/'captures'
out.mkdir(exist_ok=True)
for key, name, style in [('a','Astra','astra'),('b','Bridge','orion'),('c','Interface','lyra'),('d','Verification','sage')]:
    d("register",id=key,name=name,parent="" if key=="a" else "a",creature=style,status="working",task="Check responsive panels")
d("settings",settings={"bubbles":False,"offlineBreaks":True})
view=start()
try:
    view.resize(1240,785)
    delay(450)
    js("select('@swarm','profile')")
    delay(400)
    assert js("""const panel=$('#body .detail');
        return !panel.textContent.includes('unknown')&&panel.scrollWidth<=panel.clientWidth+1
          && panel.textContent.includes('Active agents')""")
    view.grab().save(str(out/'swarm16.png'))
    cards=[]
    for who in 'abcd':
        cards.append(js("""select('"""+who+"""','profile');return $('.characterCard h3').textContent"""))
    assert len(set(cards))==4
    assert js("return !$('.workDetails').open && $('.workDetails').textContent.includes('Assignment')")
    delay(260)
    view.grab().save(str(out/'profile16.png'))
    js("$('.workDetails').open=true")
    sync()
    assert js("return $('.workDetails').open")
    js("select('a','activity')")
    assert js("return $$('.typedEvent .eventHeading svg').length>0")
    js("""select('b');
       const file={name:'Screenshot-'+('b'.repeat(32))+'.png',screenshot:true,width:145,height:82};
       const m={id:1,sender:'@user',targets:['b'],text:'Image',time:Date.now()/1000,
         board:agent('b').board,attachments:[file],acked:[]};
       const original=call;window.loads=0;
       call=(op,p)=>{if(op!=='screenshot')return original(op,p);
          window.loads++;return Promise.resolve(document.createElement('canvas').toDataURL())};
       window.renderImage=acked=>{
         raw={...raw,messages:[{...m,acked:acked?['b']:[],receipts:acked?{b:m.time}:{} }]};render()
       };
       renderImage(false);window.firstImage=$('.ac-row .shotTile img');
    """)
    wait_for("firstImage&&firstImage.naturalWidth>0")
    assert js("""for(let i=0;i<12;i++)renderImage(i%2===0);
       return $('.ac-row .shotTile img')===firstImage && firstImage.complete && window.loads===1""")
    js("select(null)")
    d("disconnect",id="c",text="Finished the test")
    d("disconnect",id="d",text="Finished the test")
    sync()
    assert js("""const labels=[],c=document.createElement('canvas').getContext('2d');
        c.fillText=text=>labels.push(text);
        for(let t=100;t<150;t+=.2)Departures.lounge(c,t,{w:900,h:700},prefs);
        return labels.some(s=>s.includes('Offline'))&&labels.includes('0101?')&&labels.includes('1010!')&&active().length===2""")
    print("PASS four profiles, active count, folding work details, single image load across 12 receipt updates, offline conversations")
finally:
    shutdown()
