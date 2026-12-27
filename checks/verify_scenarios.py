"""Exercise live feedback and idle interactions offscreen against a disposable store.
Run with python -X utf8 -B verify_scenarios.py from the source directory.
"""
import json
import os

os.environ["QT_QPA_PLATFORM"] = "offscreen"
from verify_support import d, js, shutdown, start, sync, wait_for


def reports():
    snap = d("snapshot")
    return snap["messages"], {a["id"]: (a["status"], a["mood"], a["reason"], a["rapport"])
                              for a in snap["agents"]}


def feedback():
    # Observe the real painter's per-frame pose without replacing the gesture.
    js("""
      window.scenarioFaces = [];
      const tick = StellarArt.tick;
      StellarArt.tick = function(s, ...args) {
        tick(s, ...args);
        if (s.id !== 'worker') return;
        const face = (s.gesture?.kind || 'normal') + '/' + s.current;
        if(scenarioFaces.at(-1) !== face) scenarioFaces.push(face);
      };
    """)
    for kind, reason, action, face in [
        ("praise", "You caught the repeated receipt.", "praised", "medal/proud"),
        ("correction", "Please verify the other recipient.", "suggested a correction", "wish/thinking"),
    ]:
        wait_for("Cosmos.canGiveFeedback('worker') && $('#toast').hidden")
        d("log", id="lead", type=kind, details="worker", text=reason)
        sync()
        wait_for("scenarioFaces.includes(" + json.dumps(face) + ")")
        label = js("return $('#toast').textContent")
        assert all(part in label for part in ["Coordinator", "Reviewer", action, reason]), label
        wait_for("scenarioFaces.at(-1)==='normal/curious' && $('#toast').hidden")
        print("PASS", kind, face, label, flush=True)


CLOCK = r"""
  const check=(v,why)=>{if(!v)throw Error(why)};
  const stars=['lead','worker'].map(id=>{
    const s=StellarArt.create({...agent(id)},0);
    s.visible=true;s.chatAt=-10;
    return s;
  });
  const [a,b]=stars, E=Exploration, dims={w:900,h:720,ui:1};
  const opt={...prefs,expressions:true,intensity:1,speed:1,reduced:false,
             explore:true,visits:true,flybys:true,bubbles:false};
  const oldVisits=window.StarVisits, oldFlybys=window.Flybys;
  const visits=window.StarVisits=oldVisits.create(StellarArt.random(719));
  // Schedule overlapping flybys so the precedence assertion is exercised.
  const flybys=window.Flybys=oldFlybys.create(()=>.08,{matches:false});
  const c=document.createElement('canvas').getContext('2d');
  c.canvas.width=dims.w;c.canvas.height=dims.h;
  const words=[],outcomes=new Set(),snap={session:'scenario',messages:[],events:[]};
  const data=stars.map(s=>s.a), before=JSON.stringify(data);
  const draw=c.fillText.bind(c);
  c.fillText=(text,...args)=>{if(/^[01]{6}[?!]?$/.test(text))words.push(text);draw(text,...args)};
  let nap=false,walk=0,chat=false,interrupted=false,encounters=0,start=-1,awake=false,overlaps=0;
  // A third observer lets a visitor appear while both partners are busy.
  const witness=StellarArt.create({...agent('lead'),id:'observer',name:'Bridge'},0);
  witness.visible=true;witness.chatAt=-10;witness.screen={x:420,y:120,r:28};
  const scene=[...stars,witness];
  function step(t,context={}) {
    stars.forEach((s,i)=>s.screen={x:230+i*420,y:355,r:49});
    E.frame(stars,t,dims,opt,context);
    visits.frame(stars,t,dims,opt,false);
    if(!overlaps&&visits.busy(a)){
      // Cross the first visit deterministically, independent of the random
      // delay between visitors or changes to a role's expression choices.
      flybys.reset();
      for(let j=128;j>0;j--)flybys.frame(c,t-j,scene,dims,opt);
    }
    if(flybys.frame(c,t,scene,dims,opt)){
      encounters++;
      if(visits.busy(a))overlaps++;
    }
    visits.paint(c,dims);
    for(const s of stars){
      if(E.napping(s))nap=true;
      const p=E.takeOffset(s);
      walk=Math.max(walk,Math.hypot(p.x,p.y));
      if(visits.busy(s)){
        check(!E.busy(s)&&!flybys.busy(s),'Visit overlapped another expression');
        check(visits.appearance(s)&&flybys.appearance(s,t)===s,'Visit lost expression priority');
      }
      if(E.napping(s))check(flybys.appearance(s,t)===s,'Encounter overrode sleep');
    }
    return visits.busy(a);
  }
  try{
    E.sync(data,[],0,snap);
    for(let i=0;i<4200;i++){
      const t=i*.25, chatting=step(t);
      if(!awake&&stars.some(s=>E.napping(s))){
        const sleeper=stars.find(s=>E.napping(s));
        snap.messages.push({id:1,sender:'@user',targets:[sleeper.id]});
        E.sync(data,[],t,snap);step(t+.01);
        check(!E.napping(sleeper)&&!E.available(sleeper,t+.01),'Message failed to wake a sleeper');
        awake=true;
      }
      if(chatting&&!chat)start=t;
      chat=chatting;
      if(!chatting)continue;
      check(visits.busy(b),'One-sided quiet chat');
      if(t-start===1){
        check(visits.appearance(a).gazeX>0&&visits.appearance(b).gazeX<0,'Partners looking away');
        if(!interrupted){
          b.gesture={kind:'pat',mood:'grateful',start:t};
          check(!step(t+.01)&&!visits.busy(b),'A gesture should end the chat');
          delete b.gesture;
          interrupted=true;chat=false;
        }
      }
      if(t-start===6.5)outcomes.add(stars.map(s=>visits.appearance(s).current).join('/'));
    }
    check(nap&&awake&&walk>55&&walk<=E.walkRadius(dims,opt)+.01,'Missing wandering or interrupted nap');
    check(words.length&&outcomes.size>=2&&interrupted,'Missing quiet chat outcomes');
    check(overlaps>0,'No space visitor crossed a quiet chat');
    check(JSON.stringify(data)===before,'A simulated event altered worker data');
    return {walk:Math.round(walk),woke:awake,interrupted,words:words.length,
            encounterFrames:encounters,overlaps,outcomes:[...outcomes]};
  } finally {
    window.StarVisits=oldVisits;window.Flybys=oldFlybys;
    E.sync(state.agents,[],performance.now()/1000,state);
  }
"""


def main():
    d("settings", settings={"bubbles":False,"visits":False,"explore":False,"flybys":False,
                            "reportedOnly":True, "reduced":False, "expressions":True})
    d("register", id="lead", name="Coordinator", task="Review receipts", status="working")
    d("register", id="worker", name="Reviewer", task="Check individual delivery", parent="lead",
      status="working", mood="curious", reason="Comparing the two recipients.")
    start()
    before = reports()
    feedback()
    print("PASS accelerated scene", js(CLOCK), flush=True)
    assert reports() == before, "Visual reactions changed the chat, operational status, mood or rapport"
    print("PASS no chat, status, mood or rapport changes")


if __name__ == "__main__":
    try:
        main()
    finally:
        shutdown()
