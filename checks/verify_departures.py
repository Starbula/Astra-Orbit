"""Exercise a real disconnect, rejoin, sunset and reduced-motion setting."""
from verify_support import d, js, delay, start, sync, shutdown, wait_for

def worker():
    d("register", id="peer", name="Review", status="working", task="Check departure", parent="lead")


d("register", id="lead", name="Coordinator", status="working", task="Test the stars")
worker()
start()
try:
    js("""
      const draw=StellarArt.render;
      window.peerSamples=[];
      StellarArt.render=(c,s,x,y,r,...rest)=>{
        if(s.id==='peer' && c.canvas.id==='universe')
          peerSamples.push([s.current,x,y,!!s.departure,s.visible]);
        return draw(c,s,x,y,r,...rest);
      };
    """)
    delay(1150)
    d("disconnect",id="peer",text="Connection lost")
    sync()
    wait_for("peerSamples.some(p=>p[3])")
    assert js("return active().length===1 && links().length===0")
    delay(1850)
    assert js("""const p=peerSamples.filter(row=>row[3]);
        return p.length>3 && p.every(row=>row[0]==='resting'&&!row[4]) &&
          Math.hypot(p[0][1]-p.at(-1)[1],p[0][2]-p.at(-1)[2])>10""")
    worker()
    sync()
    wait_for("peerSamples.at(-1)[4]&&!peerSamples.at(-1)[3]")
    d("disconnect",id="peer",text="Offline")
    sync()
    delay(6850)
    count=js("return peerSamples.length")
    delay(350)
    assert js("return peerSamples.length")==count
    worker()
    d("settings",settings={"reduced":True})
    sync()
    delay(500)
    d("disconnect",id="peer",text="Quiet exit")
    sync()
    assert js("return !active().some(a=>a.id==='peer') && !peerSamples.at(-1)[3]")
    print("PASS drift, closed eyes, immediate count and link removal, return, expiry and reduced motion")
finally:
    shutdown()
