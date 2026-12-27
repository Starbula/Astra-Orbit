"""Advance a synthetic animation clock inside the actual offscreen dashboard."""
from verify_support import join, js, shutdown, start, wait_for, delay
from PySide6.QtCore import QPoint, Qt
from PySide6.QtTest import QTest


# Keep this test independent of animation frame rate and saved positions.
ANCHOR_CHECK = """
  const dims={w:900,h:760,ui:1}, E=Exploration;
  const opt={...prefs,soloPlay:false,walkFrequency:'frequent',reduced:false,explore:true,speed:1,intensity:1,expressions:true};
  const a={...agent('primary'),x:.64,y:.43,pinned:false,attention:false};
  const anchor={x:a.x,y:a.y}, x=a.x*dims.w, y=a.y*dims.h;
  const s={id:a.id,a,visible:true,custom:true,pinned:false,pos:anchor,chatAt:-10,until:-10};
  const snap={session:'manual-position',messages:[],events:[]};
  const check=(test,message)=>{if(!test)throw Error(message)};
  let away=false,returns=0,napped=false,available=false,furthest=0;
  E.sync([a],[],0,snap);
  for(let frame=0;frame<=2400;frame++){
    const t=frame/10;
    // As in Cosmos, re-project the saved anchor before each frame.
    s.screen={x:s.pos.x*dims.w,y:s.pos.y*dims.h,r:45};
    E.frame([s],t,dims,opt,{});
    const distance=Math.hypot(s.screen.x-x,s.screen.y-y);
    check(s.custom&&!s.pinned&&s.pos===anchor&&s.pos.x===.64&&s.pos.y===.43&&
          a.x===.64&&a.y===.43&&!a.pinned,'Manual layout changed during idle animation');
    check(distance<=E.walkRadius(dims,opt)+.01,'Manual position drifted outside the roaming radius');
    furthest=Math.max(furthest,distance);
    if(distance>5)away=true;
    if(!E.busy(s)){
      check(distance<.001,'Did not return to the manual position');
      if(away){returns++;away=false}
    }
    if(E.busy(s))check(E.linkOpacity(s,{id:'peer'})===0,'Link visible during break');
    napped ||= E.napping(s);
    available ||= E.available(s,t);
  }
  check(furthest>5&&returns>=2,'A moved, unpinned star never completed two walks');
  check(napped,'A moved, unpinned star never napped');
  check(available,'A moved, unpinned star was never eligible for a quiet visit');
  s.pinned=true;
  for(let t=241;t<=320;t++){
    s.screen={x,y,r:45};
    E.frame([s],t,dims,opt,{});
    check(!E.busy(s)&&!E.available(s,t)&&s.screen.x===x&&s.screen.y===y,
          'Pinning the same star should stop roaming, naps and visits');
  }
  return {returns,napped,available,furthest};
"""


UNREAD_CHECK = """
  const E=Exploration,dims={w:900,h:760,ui:1};
  const opt={...prefs,soloPlay:false,walkFrequency:'frequent',explore:true,reduced:false,speed:1,intensity:1,expressions:true};
  for(const group of [false,true]){
    const a={id:'primary',status:'working',board:'live'};
    const s={id:a.id,a,visible:true,chatAt:-10,until:-10};
    const m={id:1,board:'live',sender:a.id,targets:['@user'],group,acked:[],time:1};
    const snap={session:group?'group':'direct',agents:[a],boards:[{id:'live'}],
                events:[],messages:[m]};
    const counts=Conversations.forSnapshot(snap);
    a.unread=counts.unread(a.id);a.newGroup=counts.newGroup(a.id);
    const check=(test,msg)=>{if(!test)throw Error(snap.session+': '+msg)};
    const step=t=>{
      s.screen={x:450,y:350,r:45};
      E.frame([s],t,dims,opt,{});
    };
    check(a.unread===Number(!group)&&a.newGroup===Number(group),'Missing unread count');
    let nap=false,walk=false,available=false,woke=false;
    for(let i=0;i<=1200;i++){
      const t=i/10;
      if(i%10===0)E.sync([a],[],t,snap);
      step(t);
      walk ||= E.busy(s)&&!E.napping(s);
      available ||= E.available(s,t);
      if(!nap&&E.napping(s)){
        nap=true;
        // Incoming activity still wakes the star even if badge counts stay fixed.
        snap.messages.push({...m,id:2,sender:'@user',targets:[a.id],time:t});
        E.sync([a],[],t,snap);
        step(t);
        woke=!E.napping(s)&&!E.available(s,t);
      }
    }
    check(walk&&nap&&available,'Old unread message prevented quiet activity');
    check(woke,'New message failed to wake star');
    check(!m.acked.length&&a.unread+a.newGroup===1,'Quiet activity cleared unread badge');
  }
"""


PERSONALITY_CHECK = """
  const E=Exploration, dims={w:900,h:760,ui:1};
  const check=(v,m)=>{if(!v)throw Error(m)};
  const opt={...prefs,soloPlay:false,walkFrequency:'frequent',explore:true,speed:1,intensity:1,flybys:true,expressions:true,reduced:false};
  function walk(name,personality=true){
    const a={id:'same',original:name,status:'working'};
    const s={id:a.id,a,visible:true,chatAt:-10,until:-10};
    E.sync([a],[],0,{session:name+personality});
    let start,end,last={x:0,y:0},peak=0,minSpeed=1e6;
    for(let i=0;i<1600;i++){
      const t=i/40;
      s.screen={x:450,y:380,r:40};
      E.frame([s],t,dims,{...opt,personality},{});
      const p=E.takeOffset(s);
      if(E.phase(s)==='roam')start??=t;
      if(start&&!E.busy(s)){end=t;break}
      const speed=Math.hypot(p.x-last.x,p.y-last.y)*40;
      peak=Math.max(peak,Math.hypot(p.x,p.y));
      if(start&&t-start>1&&t-start<8)minSpeed=Math.min(minSpeed,speed);
      last=p;
    }
    check(start&&end&&minSpeed>2,name+' stalled mid-curve');
    return [end-start,peak];
  }
  const careful=walk('Verification'),playful=walk('Interface');
  check(careful[0]>playful[0]&&careful[1]<playful[1],'No difference in style');
  check(JSON.stringify(walk('Verification',false))===JSON.stringify(walk('Interface',false)),
        'Disabled personality was ignored');
  const original=window.Flybys;
  const c=document.createElement('canvas').getContext('2d');
  try{
    const fly=window.Flybys=Flybys.create(()=>0,{matches:false});
    const stars=['Astra','Interface'].map((name,i)=>{
      const s=StellarArt.create({id:name,name,creature:'lyra',status:'working'},0);
      s.visible=true;s.pos={x:240+i*420,y:380};s.chatAt=-10;return s;
    });
    const before=JSON.stringify(stars.map(s=>[s.a,s.pos]));
    const project=()=>stars.forEach(s=>s.screen={...s.pos,r:36});
    const [watcher,chaser]=stars;
    E.sync(stars.map(s=>s.a),[],100,{session:'visitors'});
    let peak=0,shared=0;
    for(let i=0;i<1400;i++){
      const t=i/10;project();
      if(t>=120)E.frame(stars,t,dims,opt,{});
      fly.frame(c,t,stars,dims,opt);
      if(E.phase(watcher)==='watch'&&E.phase(chaser)==='chase'){
        shared++;
        if(shared===1){
          BreakStatus.sync(stars);
          check(BreakStatus.read(watcher.a)?.label==='Watching'&&
                BreakStatus.read(chaser.a)?.label==='Chasing','Mismatched visitor labels');
        }
        const p=E.takeOffset(chaser);
        peak=Math.max(peak,Math.hypot(p.x,p.y));
        check(E.takeOffset(watcher).x===0&&E.takeOffset(watcher).y===0,'Watcher left its place');
        check(E.linkOpacity(watcher,chaser)===0,'Break link stayed visible');
      }
    }
    check(shared>30&&peak>55&&peak<=E.walkRadius(dims,opt),'No bounded chase and watch');
    check(stars.every(s=>!E.busy(s)),'Visitor left a persistent offset');
    check(JSON.stringify(stars.map(s=>[s.a,s.pos]))===before,'Visitor changed worker data');
    return {careful,playful,shared,peak};
  }finally{window.Flybys=original;BreakStatus.sync([])}
"""


PROFILE_CHECK = """
  const E=Exploration, dims={w:1000,h:900,ui:1};
  const base={...prefs,soloPlay:false,explore:true,reduced:false,intensity:1,speed:1,
              personality:true,expressions:true,flybys:false};
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const modes=['homebody','observer','explorer','playful','patrol','still'];
  let run=0;
  function make(style,frequency){
    const opt={...base,walkFrequency:frequency};
    if(!frequency)delete opt.walkFrequency;
    const a={id:'solo',name:'Interface',status:'working',custom:{walkStyle:style}};
    const s={id:a.id,a,visible:true,chatAt:-10,until:-10};
    E.sync([a],[],0,{session:'profile'+(++run)});
    function step(t){
      s.screen={x:500,y:450,r:40};
      E.frame([s],t,dims,opt,{});
      const {x,y}=E.takeOffset(s);
      return {x,y,phase:E.phase(s),distance:Math.hypot(x,y)};
    }
    return {opt,a,s,step};
  }
  function runClock(style,frequency){
    const {opt,a,s,step}=make(style,frequency);
    check(E.walkStyle(a,opt)===style && E.walkStyle(a,{personality:false})===style,
          'Manual style ignored: '+style);
    const state=JSON.stringify(a);
    let walks=0,naps=0,peak=0,first=0,last=null;
    for(let i=0;i<=6000;i++){
      const t=i/10,p=step(t);
      if(p.phase!==last){
        if(p.phase==='roam'){walks++;first||=t;}
        if(p.phase==='nap')naps++;
        last=p.phase;
      }
      peak=Math.max(peak,p.distance);
      check(p.distance<=E.walkRadius(dims,opt)+.001,'Walk exceeded safety radius');
      if(p.phase!=='roam')check(p.distance<.001,'Offset after break');
    }
    check(naps>0&&JSON.stringify(a)===state,'No nap or agent was changed');
    if(style==='still')check(walks===0&&!peak,'Still style walked');
    else check(walks>=2&&peak>10,'No walks for '+style);
    return {walks,naps,first,peak:Math.round(peak)};
  }
  const stats=Object.fromEntries(modes.map(m=>[m,runClock(m,'frequent')]));
  check(stats.homebody.peak<70 && stats.homebody.peak<stats.observer.peak &&
        stats.observer.peak<stats.explorer.peak && stats.explorer.peak>180,'Wrong roaming ranges');
  check(stats.homebody.naps>stats.observer.naps&&stats.observer.naps>stats.playful.naps,
        'Nap preferences missing');
  const frequent=stats.observer,occasional=runClock('observer','occasional'),
        rare=runClock('observer','rare'),missing=runClock('observer');
  check(JSON.stringify(missing)===JSON.stringify(occasional),'Missing frequency should be occasional');
  check(frequent.walks>occasional.walks&&occasional.walks>rare.walks&&
        frequent.first<occasional.first&&occasional.first<rare.first,'Wrong walk cadence');
  for(const [text,key] of [['shy','homebody'],['observant','observer'],['adventurous','explorer'],
                           ['methodical','patrol'],['bouncy','playful']]){
    check(E.walkStyle({original:'Astra',custom:{walkStyle:'auto',personality:text}},base)===key,
          'Automatic style ignored '+text);
  }
  // A patrol repeats its well-defined circuit. An explorer chooses a new bearing.
  function samples(style){
    const {step}=make(style,'frequent');
    let previous=null,trip=[];
    for(let i=0;i<=1400;i++){
      const p=step(i/10);
      if(p.phase==='roam'){
        if(previous!=='roam')trip.push([]);
        trip.at(-1).push([Math.round(p.x),Math.round(p.y)]);
      }
      if(p.phase!=='roam'&&trip.length===2)break;
      previous=p.phase;
    }
    check(trip.length===2,'Missing routes');
    return JSON.stringify(trip[0])===JSON.stringify(trip[1]);
  }
  check(samples('patrol')&&!samples('explorer'),'Patrol and exploration look alike');
  const oldFly=window.Flybys;
  try{
    let kind='rocket';
    window.Flybys={busy:()=>false,observation:()=>({kind,x:740,y:350,sign:1,scale:1,left:5})};
    for(const mode of modes){
      const {step,opt,s}=make(mode,'rare');
      opt.flybys=true;
      step(0);
      const p=step(20);
      const chase=mode==='playful'||mode==='explorer';
      check(p.phase===(chase?'chase':'watch')&&(chase?p.distance>0:!p.distance),
            'Unexpected response to rocket: '+mode);
      s.pinned=true;
      check(!step(21).distance&&!E.busy(s),'Pin did not interrupt visitor');
    }
    kind='alien';
    const {step,opt}=make('explorer','rare');opt.flybys=true;
    check(step(20).phase==='watch','Explorer should only chase selected visitors');
  }finally{window.Flybys=oldFly}
  const {step,s,a}=make('playful','frequent');
  for(let i=0;i<300;i++)if(step(i/10).distance>25)break;
  check(E.busy(s),'Need an active walk to change style');
  a.custom.walkStyle='still';
  check(!step(31).distance&&!E.busy(s),'Manual still option did not stop the current walk');
  return {styles:stats,cadence:[frequent.walks,occasional.walks,rare.walks]};
"""


SOLO_CHECK = """
  const E=Exploration,dims={w:900,h:760,ui:1};
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const gestures=window.Gestures,fly=window.Flybys,visits=window.StarVisits;
  let run=0,calls=[],visitor=false,meeting=false;
  try{
    window.Gestures={pickSolo:(style,seed,n)=>{
      calls.push([style,seed,n]);
      return {kind:'kite',mood:'delighted',category:'toys'};
    }};
    window.Flybys={busy:()=>visitor};
    window.StarVisits={busy:()=>meeting};
    function setup(style='observer',enabled=true){
      const a={id:'solo',status:'working',custom:{walkStyle:style}};
      const s={id:a.id,a,visible:true,chatAt:-10,until:-10};
      const snap={session:'solo-play-'+(++run),events:[],messages:[]};
      const opt={...prefs,walkFrequency:'frequent',explore:true,reduced:false,
                 intensity:1,speed:1,expressions:true,soloPlay:enabled};
      if(!enabled)delete opt.soloPlay;
      E.sync([a],[],0,snap);
      function step(t){
        s.screen={x:450,y:390,r:37};
        E.frame([s],t,dims,opt,{});
        return E.phase(s);
      }
      return {a,s,opt,snap,step};
    }
    for(const [style,enabled] of [['observer',false],['still',true]]){
      const {step,s}=setup(style,enabled);
      for(let i=0;i<900;i++)check(step(i/4)!=='play'&&!E.solo(s),'Unexpected solo play');
    }
    check(!calls.length,'Disabled play selected a toy');
    const {a,s,step}=setup(),before=JSON.stringify(a),order=[];
    let last=null;
    for(let i=0;i<1600;i++){
      const t=i/4,mode=step(t),toy=E.solo(s);
      if(mode&&mode!==last)order.push(mode);
      last=mode;
      if(mode==='play'){
        check(toy?.kind==='kite'&&toy.mood==='delighted'&&toy.category==='toys'&&
          toy.start<=t&&t<toy.start+toy.duration&&toy.duration===5,'Invalid toy timing or identity');
        check(E.busy(s)&&!E.napping(s)&&!E.available(s,t)&&s.screen.x===450&&s.screen.y===390,
              'Solo play moved the home or overlapped another break');
      }else check(toy===null,'Stale play descriptor');
    }
    check(order.slice(0,9).join(' ')==='roam nap play nap roam nap roam nap play',
          'Play displaced naps or ran too often: '+order);
    check(calls.length>=2&&calls.every(([key,seed,n],i)=>key==='observer'&&
          seed===StellarArt.hash(a.id)&&n===i),'Toy sequence or seed reset');
    check(JSON.stringify(a)===before&&!s.gesture,'Visual toy wrote to worker or gesture data');
    for(const change of ['off','reduced','pin','report','message','gesture','still','attention','visitor','meeting']){
      const {a,s,opt,snap,step}=setup();
      let t=0;
      while(t<130&&step(t)!=='play')t+=.25;
      check(E.solo(s),'No toy before '+change);
      if(change==='off')opt.soloPlay=false;
      if(change==='pin')s.pinned=true;
      if(change==='reduced')opt.reduced=true;
      if(change==='report')snap.events.push({id:1,type:'progress',agent:a.id});
      if(change==='message')snap.messages.push({id:1,sender:'@user',targets:[a.id]});
      if(change==='gesture')s.gesture={kind:'pat',start:t};
      if(change==='still')a.custom.walkStyle='still';
      if(change==='attention')a.attention=true;
      visitor=change==='visitor';meeting=change==='meeting';
      E.sync([a],[],t,snap);
      check(step(t+.01)!=='play'&&E.solo(s)===null,'Did not interrupt for '+change);
      visitor=meeting=false;
    }
    return order.slice(0,9);
  }finally{
    window.Gestures=gestures;window.Flybys=fly;window.StarVisits=visits;
  }
"""


def check_motion():
    # The following checks own the animation clock. Do not let a real-time
    # frame run between independent simulated timelines in the same window.
    js("Cosmos.suspend(true)")
    print('PASS solo play replaces walk slots only, local timing and interruptions',js(SOLO_CHECK))
    print('PASS six movement profiles, nap preferences, visitor responses and cadence', js(PROFILE_CHECK))
    print("PASS smooth turns, style, watcher and chaser",js(PERSONALITY_CHECK))
    print("PASS manual position, return, nap, quiet visit and pinning", js(ANCHOR_CHECK))
    js(UNREAD_CHECK)
    print("PASS unread direct and group messages, preserved badges and wake on new messages")
    js("""
      const E=Exploration, agentData=agent('primary');
      const a={...agentData,activity:'Testing the local animation',attention:false};
      const s={id:a.id,a,visible:true,pos:{x:.5,y:.5},seed:1,color:'#cc92ff'};
      const pos=s.pos, dims={w:900,h:760,ui:1};
      const opt={...prefs,soloPlay:false,walkFrequency:'frequent',reduced:false,explore:true,speed:1,intensity:1,expressions:true,bubbles:true};
      const scene=[s], snap={session:'test',messages:[],events:[]};
      const check=(test,msg)=>{if(!test)throw Error(msg)};
      const report=JSON.stringify(a);
      const set=(t,context={},options=opt,x=450,y=355)=>{
        s.screen={x,y,r:45};
        E.frame(scene,t,dims,options,context);
        return Math.hypot(s.screen.x-x,s.screen.y-y);
      };
      const reset=()=>{
        snap.session+='x';snap.events=[];snap.messages=[];
        E.sync([a],[],0,snap);
      };
      const waitForNap=()=>{
        for(let t=0;t<=80;t+=.25){
          set(t);
          if(E.napping(s))return t;
        }
        throw Error('No nap during a quiet minute');
      };
      reset();
      let sawThought=false,sawNap=false,moved=0,previous=0;
      for(let t=0;t<95;t+=.1){
        const distance=set(t);
        if(t<9)check(distance===0&&!E.napping(s),'Moved immediately');
        check(distance<=E.walkRadius(dims,opt)+.01&&Math.abs(previous-distance)<34,'Unbounded movement');
        check(!E.napping(s)||$('#thought').hidden,'Nap overlaps a visible thought');
        previous=distance;moved=Math.max(moved,distance);sawNap||=E.napping(s);
        WorkSignals.frame(t,scene,dims,opt);
        sawThought||=!$('#thought').hidden;
      }
      check(moved>14&&sawThought&&sawNap,'A quiet active star should move, show its real thought and nap');
      check(s.pos===pos&&s.pos.x===.5&&s.pos.y===.5&&JSON.stringify(a)===report,'Modified worker or layout');
      check(E.takeOffset(null).x===0,'Null drag source');
      reset();
      for(let t=0;t<40;t+=.1){
        if(set(t)>10){
          const x=s.screen.x,y=s.screen.y;
          set(t,{hover:s,pointer:{x,y}});
          check(E.busy(s)&&s.screen.x===x&&s.screen.y===y,'Hover interrupted walk');
          const delta=E.takeOffset(s);
          check(Math.abs(delta.x+450-x)<.01&&Math.abs(delta.y+355-y)<.01,'Incorrect drag origin');
          set(t,{drag:{agent:null,moved:true}},opt,-50,355);
          set(t+.1,{drag:{agent:null,moved:true}},opt,-50,355);
          check(E.busy(s)&&E.takeOffset(s).x!==delta.x,'Panning offscreen stopped the walk');
          check(set(t+.2,{drag:{agent:s,moved:true}})===0,'Double drag offset');
          break;
        }
      }
      reset();
      for(const change of ['message','report','gesture','move','typing','attention','link']){
        const t=waitForNap()+.1;
        set(t,{hover:s,selected:s.id,pointer:{x:s.screen.x,y:s.screen.y}});
        set(t,{drag:{agent:null,moved:true}},opt,-50,355);
        check(E.napping(s),'Pan woke a sleeper');
        let context={},links=[];
        if(change==='message')snap.messages.push({id:7,sender:'@user',targets:[s.id]});
        if(change==='report')snap.events.push({id:5,agent:s.id,type:'progress'});
        if(change==='link')links=[{from:s.id,to:'other',time:55}];
        if(change==='gesture')s.gesture={kind:'pat',start:t};
        if(change==='move')context.drag={agent:s,moved:true};
        if(change==='typing')a.typing_until=Date.now()/1000+10;
        if(change==='attention')a.attention=true;
        E.sync([a],links,t,snap);set(t,context);
        check(!E.napping(s)&&!E.available(s,t),'Did not wake for '+change);
        delete s.gesture;a.attention=false;delete a.typing_until;reset();
      }
      for(const mode of ['pinned','blocked','reduced','off','nearby','edge','feed','follow']){
        reset();
        s.pinned=mode==='pinned';
        if(mode==='nearby')scene.push({screen:{x:490,y:359,r:55}});
        if(mode==='feed')$('#feed').hidden=false;
        if(mode==='blocked')a.displayStatus='blocked';
        const settings={...opt,reduced:mode==='reduced',explore:mode!=='off'};
        for(let t=0;t<=85;t+=.5){
          const distance=set(t,mode==='follow'?{track:s.id}:{},settings,mode==='edge'?30:450);
          check(!distance&&!E.napping(s),'Inappropriate animation during '+mode);
        }
        scene.length=1;$('#feed').hidden=true;a.displayStatus='working';
      }
      s.pinned=s.custom=false;reset();
      const oldVisits=window.StarVisits;
      try{
        window.StarVisits={busy:()=>true};
        for(let t=0;t<=30;t++)set(t);
        check(E.available(s,30)&&!E.busy(s),'Quiet visit displaced or prematurely ended');
      }finally{window.StarVisits=oldVisits}
      E.sync([],[],31,snap);
      check(!E.busy(s)&&!E.available(s,32),'Departed worker still eligible');
    """)
    print('PASS bounded movement, thoughts, naps, wake, collisions, pins, drag, visit, reduced motion and departure')


def check_pan(view):
    # Use Qt events in this offscreen window so the canvas performs its
    # normal hit testing and pointer capture, including modifier handling.
    js("""
      const frame=Flybys.frame;
      Flybys.frame=function(ctx,t,active,dims,opt,cam){
        window.panStar=active.find(s=>s.id==='primary');
        window.panCamera={...cam};
        frame(ctx,t,active,dims,opt,cam);
      };
    """)
    wait_for('window.panStar?.screen?.r>0')
    def point():
        return QPoint(*map(round, js("""
          const r=$('#universe').getBoundingClientRect(),p=panStar.screen;
          return [r.left+p.x,r.top+p.y];
        """)))
    def drag(start, modifier):
        end=start+QPoint(70,-38)
        QTest.mousePress(widget,Qt.LeftButton,modifier,start)
        delay(45)
        QTest.mouseMove(widget,end,50)
        delay(75)
        QTest.mouseRelease(widget,Qt.LeftButton,modifier,end)
        delay(180)
    widget=view.focusProxy() or view
    initial=js("return Cosmos.position('primary')")
    camera=js('return panCamera')
    js("Cosmos.gesture('primary','kite','delighted')")
    drag(point(),Qt.NoModifier)
    assert js("return Cosmos.position('primary')")==initial
    assert js("return panStar.gesture?.kind==='kite' && !selected")
    shifted=js('return panCamera')
    assert shifted['x']<camera['x'] and shifted['y']>camera['y']
    drag(point(),Qt.ShiftModifier)
    wait_for("Number.isFinite(agent('primary').x)")
    moved=js("return Cosmos.position('primary')")
    assert moved['x']>initial['x'] and moved['y']<initial['y']
    assert js('return panCamera')==shifted
    before_click=js("return panStar.until")
    QTest.mouseClick(widget,Qt.LeftButton,Qt.NoModifier,point())
    wait_for("selected==='primary'")
    assert js("return panStar.until")==before_click, "Passive click triggered a reaction"
    js("select(null)")
    print('PASS pan over a playing star, Shift+drag changes home, click selects')


if __name__ == '__main__':
    join('Checking quiet-time behaviour')
    view=start()
    try:
        check_pan(view)
        check_motion()
    finally:
        shutdown()
