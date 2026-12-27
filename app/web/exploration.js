/* Quiet-time decoration, never an agent status. The renderer projects all
   stars from their real positions before this pass, so offsets cannot drift
   into the saved layout. Links, hit targets and labels then use that projection. */
window.Exploration=(()=>{
  'use strict';
  const {sin,cos,PI,hypot,min,max,exp}=Math;
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const records=new Map();
  let session,lastMessage=0,lastEvent=0,frameTime=0,nextVisit=0,archived=false;

  // Control points are fractions of the available radius. The shared curved
  // path solver preserves each profile's silhouette at every window size.
  const profiles={
    homebody:{seconds:10,nap:6,cycle:['walk','nap','nap'],interest:'watch',
      points:[[.10,-.13],[.30,-.06],[.19,.14]]},
    observer:{seconds:13,nap:5,cycle:['walk','nap'],interest:'watch',
      points:[[.12,-.22],[.47,-.35],[.56,.05],[.29,.31]]},
    explorer:{seconds:14,nap:3.8,cycle:['walk','nap','walk','walk'],interest:'selective',
      points:[[.53,-.61],[.94,-.16],[.70,.58],[-.03,.98],[-.76,.57],[-.87,-.29]]},
    playful:{seconds:9.8,nap:3,cycle:['walk','nap','walk','walk','walk'],interest:'chase',
      points:[[.26,-.43],[.61,.21],[.9,-.41],[.79,.48],[.26,.34],[-.12,.82],[-.57,.34],[-.44,-.34]]},
    patrol:{seconds:12,nap:4,cycle:['walk','nap','walk'],interest:'watch',
      points:[[.38,-.34],[.66,-.34],[.66,.58],[-.66,.58],[-.66,-.34],[-.38,-.34]]},
    still:{nap:5,cycle:['nap'],interest:'watch'}
  };
  const defaults={astra:'explorer',verification:'observer',interface:'playful',bridge:'patrol'};
  function movementHint(text){
    if(/homebody|shy|reserved|sleepy|cosy|cozy|introvert/i.test(text))return 'homebody';
    if(/playful|bouncy|energetic|excitable|creative|expressive/i.test(text))return 'playful';
    if(/methodical|systematic|patrol|precise|analytical|orderly|disciplined/i.test(text))return 'patrol';
    if(/explor|adventur|curio|bold|inquisitive/i.test(text))return 'explorer';
    if(/observ|calm|quiet|gentle|patient|careful|thoughtful|cautious/i.test(text))return 'observer';
  }
  function walkStyle(a,opt={}){
    const chosen=a.custom?.walkStyle;
    if(typeof chosen==='string'&&Object.hasOwn(profiles,chosen))return chosen;
    if(opt.personality===false)return 'observer';
    const name=String(a.original||a.name||'').trim().toLowerCase();
    return movementHint(a.custom?.personality)||
      (Object.hasOwn(defaults,name)&&defaults[name])||
      movementHint(a.personality||a.style)||
      ['explorer','observer','patrol','playful'][StellarArt.hash(name||a.id)%4];
  }
  // Missing settings use the calmer default, including older saved profiles.
  function extraRest(opt){
    return opt.walkFrequency==='frequent'?0:opt.walkFrequency==='rare'?55:14;
  }

  function wake(record,t,reset=false){
    record.mode=null;
    record.due=t+10+record.stagger;
    record.quiet=t;
    record.eligible=false;
    if(reset)record.x=record.y=0;
  }

  function sync(agents,links,t,snapshot){
    if(session!==snapshot?.session){
      records.clear();session=snapshot?.session;
      lastMessage=lastEvent=nextVisit=0;
    }
    archived=!!snapshot?.sessions?.some(row=>row.id===session&&row.archived);
    // Use activity and participant metadata only. A routine presence check
    // updates 'seen' but isn't a new work report.
    const changed=new Set();
    // Both snapshot lists are ordered by increasing database ID.
    const messages=snapshot?.messages||[],events=snapshot?.events||[];
    for(let i=messages.length-1;i>=0&&messages[i].id>lastMessage;i--){
      const m=messages[i];
      changed.add(m.sender);
      for(const id of m.targets||[])changed.add(id);
    }
    for(let i=events.length-1;i>=0&&events[i].id>lastEvent;i--){
      const e=events[i];
      if(!['heartbeat','work_bubble'].includes(e.type))changed.add(e.agent);
    }
    lastMessage=messages.at(-1)?.id??lastMessage;
    lastEvent=events.at(-1)?.id??lastEvent;
    const contacts=new Map();
    for(const edge of links||[]){
      let time=edge.time||0;
      for(const s of edge.signals||[])time=max(time,s.time||0);
      for(const id of [edge.from,edge.to])contacts.set(id,max(time,contacts.get(id)||0));
    }
    const present=new Set();
    for(const a of agents){
      if(!['idle','working'].includes(a.status))continue;
      present.add(a.id);
      let record=records.get(a.id);
      if(!record||record.started!==a.started||record.board!==a.board){
        const seed=StellarArt.hash(a.id);
        record={started:a.started,board:a.board,seed,stagger:seed%800/100,visits:0,walkSlots:0,plays:0,contact:0};
        wake(record,t,true);records.set(a.id,record);
      }
      const signature=JSON.stringify([a.activity,a.task,a.public_summary_at,a.mood,a.reason,
        a.status,a.displayStatus,a.attention,a.typing_reply,a.x,a.y,a.pinned,
        a.custom?.walkStyle,a.custom?.personality,a.personality,a.style]);
      const contact=contacts.get(a.id)||0;
      if(record.signature!==signature||changed.has(a.id)||contact>record.contact)wake(record,t);
      if(record.signature!==signature)record.agent=null;
      record.signature=signature;
      record.contact=max(contact,record.contact);
    }
    for(const id of records.keys())if(!present.has(id))records.delete(id);
  }

  function clearPath(s,x,y,stars,dims,planning=true){
    const {r}=s.screen,k=dims.ui||1;
    const side=max(1.65*r,68*k);
    // Plan walks inside the viewport. A camera pan can later move the
    // entire route off screen without interrupting the walk.
    if(planning){
      if(x<side||x>dims.w-side||y<1.7*r+25*k||y>dims.h-1.6*r-68*k)return false;
      if(y<110*k&&(x<210*k||x>dims.w-165*k))return false;
    }
    for(const other of stars){
      if(other===s||!other.screen)continue;
      const p=other.screen,dx=Math.abs(p.x-x),dy=Math.abs(p.y-y);
      if(hypot(dx,dy)<1.44*(r+p.r)+16*k)return false;
      if(dx<110*k&&dy<1.28*(r+p.r)+42*k)return false;
    }
    return true;
  }

  // Plan a short walk relative to the star's own home. Convex blends keep
  // every sample in the same disc, including the bends between waypoints.
  function walkRadius(dims,opt){
    return min(240,.27*min(dims.w,dims.h))*min(1,opt.intensity);
  }
  function route(record,s,stars,dims,opt){
    const radius=walkRadius(dims,opt);
    const {x,y}=s.screen;
    // Patrol repeats a familiar circuit. The other walks rotate and mirror
    // each time. In a tight space, try a different direction then a smaller arc.
    const trip=record.kind==='patrol'?0:record.visits+1;
    const rng=StellarArt.random(record.seed+Math.imul(trip,1597334677));
    const direction=rng()>.5?1:-1,bearing=2*PI*rng();
    const origin={x:0,y:0};
    for(const scale of [1,.72,.47]){
      for(let i=0;i<8;i++){
        const angle=bearing+i*PI/4,dx=radius*scale*cos(angle),dy=radius*scale*sin(angle);
        const stops=[origin,...record.style.points.map(([a,b])=>({
          x:a*dx-b*direction*dy,y:a*dy+b*direction*dx
        })),origin];
        // Check the actual rounded curve, including the return leg.
        let clear=true;
        for(let j=1;j<stops.length*8;j++){
          const p=pointAlong(stops,j/(stops.length*8));
          if(!clearPath(s,x+p.x,y+p.y,stars,dims)){clear=false;break}
        }
        if(clear)return stops;
      }
    }
    return null;
  }
  // Join quadratic curves at the midpoint of each leg, with matching
  // velocity on either side and zero velocity only at departure and arrival.
  function pointAlong(path,u){
    const step=u*path.length,i=min(path.length-1,Math.floor(step)),f=step-i;
    const a=path[max(0,i-1)],b=path[i],c=path[min(i+1,path.length-1)];
    const left=(1-f)**2*.5,right=f*f*.5,middle=1-left-right;
    return {x:a.x*left+b.x*middle+c.x*right,y:a.y*left+b.y*middle+c.y*right};
  }
  function followRoute(record,u,dims,opt){
    const p=pointAlong(record.path,u);
    const scale=min(1,walkRadius(dims,opt)/record.radius);
    record.x=p.x*scale;record.y=p.y*scale;
  }

  function begin(record,s,t,stars,dims,opt){
    const style=record.style;
    if(!style.points&&(opt.expressions===false||t-record.quiet<22))return;
    const {x,y}=s.screen;
    if(!clearPath(s,x,y,stars,dims)){record.due=t+4;return}
    const wantsNap=style.cycle[record.visits%style.cycle.length]==='nap';
    if(wantsNap && t-record.quiet>=22 && opt.expressions!==false){
      record.mode='nap';record.duration=style.nap+record.stagger*.1;
    }else{
      // The second walk slot, then every third one, can become a brief
      // visual game. Never dispatch a gesture, mutate a worker or skip a nap.
      const mayPlay=opt.soloPlay===true&&!wantsNap&&style.points&&record.walkSlots%3===1;
      const toy=mayPlay&&window.Gestures?.pickSolo?.(record.kind,record.seed,record.plays);
      if(toy){
        record.mode='play';
        record.duration=5;
        record.toy={kind:toy.kind,mood:toy.mood,category:toy.category,start:t,duration:record.duration};
        record.plays++;
      }else{
        record.path=route(record,s,stars,dims,opt);
        if(!record.path){record.due=t+4;return}
        record.radius=walkRadius(dims,opt);
        record.mode='roam';
        record.duration=(style.seconds+.1*record.stagger)/max(.6,min(1.4,opt.speed));
      }
      if(!wantsNap)record.walkSlots++;
    }
    record.start=t;
    record.visits++;
    nextVisit=t+record.duration+1;
  }

  function noticeVisitor(rec,s,target,stars,dims,opt,dt){
    if(rec.mode!=='watch'&&rec.mode!=='chase'){
      const interest=rec.style.interest;
      const playful=interest==='chase'||interest==='selective'&&
        ['rocket','probe','lander','station','comet','sail'].includes(target.kind);
      rec.mode=playful?'chase':'watch';
      rec.pauseX=rec.x;rec.pauseY=rec.y;
    }
    // A watcher pauses to look. A chaser follows just behind the visitor
    // within its own walking radius. Both ease home before the flight ends.
    const weight=min(1,target.left/1.9);
    let x=rec.pauseX,y=rec.pauseY;
    if(rec.mode==='chase'){
      const p=s.screen;
      x=target.x-p.x-target.sign*(p.r+56*target.scale);
      y=target.y-p.y;
      const limit=walkRadius(dims,opt)*.96;
      const scale=min(1,limit/max(1,hypot(x,y)));
      x*=scale;y*=scale;
    }
    const dx=x*weight-rec.x,dy=y*weight-rec.y;
    const k=min(1-exp(-dt*3.6),dt*135/max(1,hypot(dx,dy)));
    const nx=rec.x+dx*k,ny=rec.y+dy*k;
    if(rec.mode==='watch'||clearPath(s,s.screen.x+nx,s.screen.y+ny,stars,dims)){
      rec.x=nx;rec.y=ny;
    }
  }

  function frame(stars,t,dims,opt,context={}){
    const {pointer,hover,drag,track}=context;
    const dt=max(0,min(.1,t-frameTime));
    frameTime=t;
    const rest=extraRest(opt);
    const off=opt.explore===false||opt.reduced||reduced?.matches||opt.intensity<=0||opt.speed<=0||
      archived||session==='preview'||(typeof offline!=='undefined'&&offline)||
      document.hidden||document.querySelector('#board:not([hidden]),#feed:not([hidden]),#shade:not([hidden]),#popup:not([hidden]),#gestures:not([hidden])');

    // Serve the longest-waiting eligible worker before repeat visits.
    const byDue=stars.slice().sort((a,b)=>(records.get(a.id)?.due??Infinity)-(records.get(b.id)?.due??Infinity));
    for(const s of byDue){
      const rec=records.get(s.id);
      if(!rec||!s.screen)continue;
      const a=s.a,p=s.screen;
      if(rec.agent!==a||rec.personality!==opt.personality||rec.chosen!==a.custom?.walkStyle){
        const kind=walkStyle(a,opt);
        if(rec.kind&&rec.kind!==kind){wake(rec,t,true);rec.visits=rec.walkSlots=0}
        rec.agent=a;rec.personality=opt.personality;rec.chosen=a.custom?.walkStyle;
        rec.kind=kind;rec.style=profiles[kind];
      }
      const speaking=window.WorkSignals?.speaking?.(s.id);
      // A manual placement sets the centre of an excursion. Only a pin locks it.
      if(off||!s.visible||s.pinned||drag?.agent===s&&drag.moved){
        wake(rec,t,true);continue;
      }
      // The pointer may cross a sleeping star on its way to pan. Keep
      // active breaks running until a deliberate move, gesture or update.
      const onBreak=rec.mode||window.StarVisits?.busy(s);
      const held=drag?.agent===s||(!onBreak&&!drag&&(hover===s||
        pointer&&hypot(pointer.x-p.x-rec.x,pointer.y-p.y-rec.y)<max(40,1.96*p.r)));
      const blocked=held||track===s.id||s.gesture||t<s.until||
        t-s.chatAt<3||a.attention||a.need||a.blockers?.length||a.inferred||
        !['idle','working'].includes(a.displayStatus||a.status)||
        a.typing_until>Date.now()/1000||window.Distraction?.active(s.id);
      const stopPlay=rec.mode==='play'&&(opt.soloPlay!==true||speaking||
        window.StarVisits?.busy(s)||window.Flybys?.busy?.(s));
      if(blocked||stopPlay||rec.mode==='nap'&&(speaking||opt.expressions===false))wake(rec,t);
      rec.eligible=!blocked&&!speaking;
      const observing=rec.mode==='watch'||rec.mode==='chase';
      const visitor=rec.eligible&&opt.expressions&&opt.flybys!==false&&rec.mode!=='nap'&&rec.mode!=='play'&&
        (rec.mode||t-rec.quiet>=18)&&window.Flybys?.observation?.(s);
      if(visitor){
        noticeVisitor(rec,s,visitor,stars,dims,opt,dt);
        p.x+=rec.x;p.y+=rec.y;continue;
      }
      if(observing){
        rec.mode=null;
        rec.due=t+12+rec.stagger;
      }
      if(!rec.mode&&rec.eligible&&t>=rec.due+rest&&(!nextVisit||t>=nextVisit+rest*.5)&&
        !window.StarVisits?.busy(s)&&!window.Flybys?.busy?.(s)){
        begin(rec,s,t,stars,dims,opt);
      }
      if(rec.mode){
        const u=min(1,(t-rec.start)/rec.duration);
        if(rec.mode==='roam')followRoute(rec,u,dims,opt);
        if(u>=1){rec.mode=null;rec.due=t+12+rec.stagger;rec.x=rec.y=0}
      }else if(!held){
        // Return softly after an update.
        const decay=max(exp(-dt*8),1-230*dt/max(.1,hypot(rec.x,rec.y)));
        rec.x*=decay;rec.y*=decay;
        if(hypot(rec.x,rec.y)<.1)rec.x=rec.y=0;
      }
      if(!rec.x&&!rec.y)continue;
      if(rec.mode&&!clearPath(s,p.x+rec.x,p.y+rec.y,stars,dims,false))wake(rec,t);
      p.x+=rec.x;p.y+=rec.y;
    }
  }

  function linkOpacity(a,b){
    return busy(a)||busy(b)?0:1;
  }
  function takeOffset(s){
    const rec=records.get(s?.id);
    return rec?{x:rec.x,y:rec.y}:{x:0,y:0};
  }
  function busy(s){
    const rec=records.get(s?.id);
    return !!(rec&&(rec.mode||rec.x||rec.y));
  }
  function available(s,t){
    const rec=records.get(s?.id);
    return !!rec?.eligible&&!busy(s)&&t-rec.quiet>=18;
  }
  function solo(s){
    const rec=records.get(s?.id);
    return rec?.mode==='play'?rec.toy:null;
  }
  function napping(s){return records.get(s?.id)?.mode==='nap'}
  function paint(c,s,t){
    const rec=records.get(s.id);
    if(rec?.mode!=='nap')return;
    const {x,y,r}=s.screen;
    const progress=(t-rec.start)/rec.duration;
    c.save();
    c.translate(x+r*.82,y-r*.72);
    c.lineCap='round';c.lineJoin='round';c.strokeStyle='#efe3ff';
    c.shadowColor=s.color;c.shadowBlur=4;
    for(let i=0;i<2;i++){
      const u=(progress*1.6+i*.5)%1;
      const k=max(4,r*.145)*(.72+u*.48);
      c.save();c.globalAlpha*=sin(PI*u)*min(1,progress*6,(1-progress)*6);
      c.translate(r*u*.56,-r*u*.83);c.rotate(-.22);c.lineWidth=max(1.5,k*.38);
      c.beginPath();c.moveTo(-k,-k);c.lineTo(k,-k);c.lineTo(-k,k);c.lineTo(k,k);c.stroke();
      c.restore();
    }
    c.restore();
  }
  function phase(s){return records.get(s?.id)?.mode||null}
  return {sync,frame,walkStyle,walkRadius,linkOpacity,busy,napping,solo,paint,takeOffset,available,phase};
})();
