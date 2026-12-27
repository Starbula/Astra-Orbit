/* Camera, distant sky, sprite scheduling and live relationship overlays.
   Load creatures.js first. The scene is only a projection of the supplied agents.
   It never invents work, flags attention, or acknowledges incoming messages. */
(() => {
  'use strict';
  const {sin,cos,PI,max,min,exp,abs,round,sqrt,hypot} = Math, TAU=PI*2;
  const clamp = (n,l,h)=>min(h,max(l,n));
  const smooth = f => {f=clamp(f,0,1);return f*f*(3-2*f)};
  const art=window.StellarArt, now=()=>performance.now()/1000;
  const homes={astra:[463,394], lyra:[713,201], orion:[224,205], sage:[137,496], sol:[734,584], echo:[346,672]};
  const defaults={
    brightness:1, nebula:1, stars:1, particles:1, size:1, speed:1, intensity:1, zoomUI:1,
    links:true, selection:true, expressions:true, reduced:false, resting:false, quality:'high', fps:60
  };
  const skyImg=new Image();
  skyImg.src='assets/nebula.png';
  const agentMap=new Map();
  let canvas, ctx, cb, dims, anim, suspended=false, last=0, lastPortrait=0, dirty=true;
  let selected=null, relations=[], active=[], opt={...defaults}, sunset=0, leader=null;
  let hover=null, drag=null, pointer=null;
  const panHint='Drag to pan. Shift + drag an unpinned star to move it.';
  let cam={x:.5,y:.5,z:1}, target={...cam}, track=null;
  let portraits=[], watcher, discover, sizeWatcher;
  const dust=[], rng=art.random(920322);
  for(let i=0;i<450;i++) dust.push({x:rng(),y:rng(),p:TAU*rng(),depth:rng(),size:.35+rng()**5*1.9});
  const inSky = a => a.status==='completed' ? opt.resting : !['disconnected','failed'].includes(a.status);
  const hasPos = a => Number.isFinite(a.x)&&Number.isFinite(a.y);
  const interact = () => {dirty=true;};
  const idOf = x => x==null ? null : String(x);
  const get = id => agentMap.get(idOf(id));

  function fit(cv,w,h) {
    const limit=opt.quality==='high'?2:opt.quality==='medium'?1.5:1;
    const dpr=clamp(devicePixelRatio || 1,1,limit);
    const W=max(1,round(w*dpr)),H=max(1,round(h*dpr));
    if(cv.width!==W)cv.width=W;
    if(cv.height!==H)cv.height=H;
    return dpr;
  }

  // Resizing an HTML canvas erases it. Observe size changes here and only
  // commit the new buffer inside the animation frame which will fill it.
  let resizePending=false;
  function requestResize(){
    resizePending=true;
    dirty=true;
  }

  function resize() {
    if(!canvas) return;
    const rect=canvas.getBoundingClientRect();
    if(!rect.width || !rect.height)return;
    resizePending=false;
    const w=rect.width, h=rect.height;
    const dpr=fit(canvas,w,h);
    const scale=min(w/905,h/896);
    dims={w,h,dpr,scale,ui:clamp(scale,.58,1.8)};
    ctx.setTransform(dpr,0,0,dpr,0,0);
    dirty=true;
  }

  function scanPortraits() {
    portraits=Array.from(document.querySelectorAll('canvas[data-avatar]'),cv=>({
      cv, c:cv.getContext('2d'), id:cv.dataset.avatar
    }));
    dirty=true;
  }

  function mount(surface,hooks={}) {
    if(canvas) destroy();
    canvas=typeof surface==='string'?document.querySelector(surface):surface;
    cb=hooks; canvas.dataset.universe='';
    canvas.title=panHint;
    canvas.setAttribute('aria-description',panHint);
    ctx=canvas.getContext('2d',{alpha:false});
    resize();
    sizeWatcher=new ResizeObserver(requestResize); sizeWatcher.observe(canvas);
    watcher=new AbortController();
    const on=(el,n,fn,more={})=>el.addEventListener(n,fn,{...more,signal:watcher.signal});
    on(window,'resize',requestResize);
    on(window,'pointermove',move);
    on(canvas,'pointerdown',e=>{if(e.button===2)menu(e);else down(e)});
    on(canvas,'pointerup',up);
    on(canvas,'pointercancel',cancelDrag);
    on(canvas,'contextmenu',e=>{e.preventDefault();if(e.button!==2)menu(e)});
    on(canvas,'wheel',wheel,{passive:false});
    on(canvas,'dblclick',e=>{const s=pick(point(e)); if(s) follow(s.id);else reset()});
    on(document,'visibilitychange',()=>{last=0;requestResize()});
    on(canvas,'contextrestored',requestResize);
    on(window,'blur',cancelDrag);
    discover=new MutationObserver(records=>{
      // Changes to text and activity indicators don't invalidate the avatar list.
      const containsAvatar = n => n.nodeType===1 && (n.matches('canvas[data-avatar]') || n.querySelector('canvas[data-avatar]'));
      if(records.some(r=>r.type==='attributes' ||
        Array.from(r.addedNodes).some(containsAvatar) || Array.from(r.removedNodes).some(containsAvatar))) scanPortraits();
    });
    discover.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-avatar']});
    scanPortraits();
    last=0; anim=requestAnimationFrame(frame);
  }
  function destroy() {
    cancelAnimationFrame(anim);
    watcher?.abort(); sizeWatcher?.disconnect(); discover?.disconnect();
    portraits=[]; canvas=null;
  }

  function update(agents=[],selectedId=null,settings={},links=[]) {
    const t=now(), prev=selected, oldQuality=opt.quality;
    opt={...defaults,...settings};
    if(opt.quality!==oldQuality) requestResize();
    selected=idOf(selectedId);
    const retained=new Set();
    for (const a of agents) {
      if(!a || a.id==null) continue;
      const id=idOf(a.id);
      retained.add(id);
      let s=get(id);
      if(!s) {
        s=art.create(a,t); agentMap.set(id,s);
        s.visible=false; s.vanish=0; s.pos=null;
      }
      const changed=a.status!==s.a.status;
      const shouldShow=inSky(a);
      if(!s.visible && shouldShow) {
        s.formed=t;s.vanish=0;
        // A replacement may now occupy a returning worker's previous slot.
        if(!s.custom&&!s.pinned)s.pos=null;
        s.drawPos=null;
      }
      // Let a departing star settle before the dissolve. Keep its last
      // reported mood intact for the profile and conversation history.
      if(s.visible && !shouldShow && changed && !opt.reduced){
        if(a.status==='disconnected')Departures.prepare(s,t,opt);
        else s.vanish=t+2.2;
      }
      if(shouldShow||opt.reduced||s.departure&&(!opt.intensity||!opt.speed))Departures.cancel(s);
      if(!shouldShow||a.status==='completed')s.gesture=null;
      const moved = s.a.x!==a.x || s.a.y!==a.y;
      if(!s.pos || moved || a.pinned!==s.a.pinned) {
        if (hasPos(a)) {s.pos={x:a.x,y:a.y};s.custom=true;}
        else if(moved) {s.custom=false;s.pos=null;}
        s.pinned=!!a.pinned;
      }
      art.assign(s,a);
      s.visible=shouldShow;
      if(id===selected && id!==prev) s.selectedAt=t;
    }
    for(const id of agentMap.keys()) if(!retained.has(id)) agentMap.delete(id);
    active=[...agentMap.values()].filter(s=>s.visible||s.vanish>t);
    Departures.sync([...agentMap.values()],opt,state?.session);
    window.Exploration?.sync(agents,links,t,state);
    layout();
    if(track && !get(track)?.visible) track=null;
    relations=[];
    if(Array.isArray(links)) {
      const seen=new Set();
      for(const item of [...links].sort((a,b)=>(b.time||0)-(a.time||0))) {
        const a=get(item.from), b=get(item.to);
        if(!a?.visible || !b?.visible || a===b) continue;
        const sig=JSON.stringify([a.id,b.id].sort());
        if(seen.has(sig))continue;
        seen.add(sig);
        const time=Number(item.time) || 0;
        if(time>0 && abs(Date.now()-time)<1800) {
          a.partner=b.id; b.partner=a.id;
          b.chatAt=a.chatAt=t+(time-Date.now())/1000;
        }
        // Keep the same path even when a reply travels in the opposite direction.
        const backwards=b===leader || (a!==leader && a.id>b.id);
        const relay=backwards?{a:b,b:a}:{a,b};
        const signals=(item.signals||[]).slice(-24).map(s=>({...s,reverse:s.from===relay.b.id}));
        relations.push({...relay,time,backwards,seed:art.hash(sig),signals,sibling:item.sibling,expires:item.expires});
        if(relations.length>=max(12,active.length*1.4)) break;
      }
    }
    interact();
  }

  function layout(force=false) {
    const taken=[], used=new Set(), n=active.length;
    const available=[];
    // Preserve dragged or pinned positions. Initially place the originals as
    // in the reference; repeated identities receive independent free positions.
    const live=active.filter(s=>s.visible&&s.a.status!=='completed');
    const roots=live.filter(s=>!s.a.parent);
    leader=roots.find(s=>s.key==='astra'&&live.some(other=>other.a.parent===s.id))
      ||roots.find(s=>s.key==='astra')||roots.find(s=>/coordinator/i.test(s.a.role||''))||null;
    // Occupied slots belong to the star, not to its index in the current
    // roster. Only a new arrival or an explicit Arrange needs a new slot.
    for(const s of active) {
      if(force && s.visible && !s.pinned){s.custom=false;s.pos=null;}
      if(!s.pos)continue;
      taken.push(s.pos);
      used.add(s.key);
    }
    // Reserve the middle for the live coordinator, then distribute direct reports
    // across an ellipse. Existing pins and deliberate drags take priority.
    if(leader&&!leader.pos&&!taken.some(p=>hypot(p.x-.5,p.y-.465)<.16)){
      leader.pos={x:.5,y:.465};taken.push(leader.pos);used.add(leader.key);
    }
    const members=live.filter(s=>s!==leader);
    const arcs=[[],[-.23],[-.82,-.18],[-.804,-.196,.40],
       [-.79,-.21,.20,.80],[-.73,-.27,.10,.545,.89],
       [-.715,-.285,.018,.295,.705,.982],[-.79,-.5,-.21,.066,.343,.657,.934]];
    if(leader&&leader.pos&&taken.includes(leader.pos)&&n<=8&&arcs[members.length]){
      members.forEach((s,i)=>{
        if(s.pos)return;
        const phi=PI*arcs[members.length][i];
        const place={x:.5+.342*cos(phi),y:.465+.311*sin(phi)};
        if(!taken.some(p=>hypot(p.x-place.x,p.y-place.y)<.168)){
          s.pos=place;taken.push(s.pos);used.add(s.key);
        }
      });
    }
    for(const s of active) {
      if(s.pos) continue;
      const home=homes[s.key], place={x:home[0]/905,y:home[1]/896};
      if(!used.has(s.key) && (n<=8 || s.key==='astra') &&
         !taken.some(p=>hypot(place.x-p.x,place.y-p.y)<.16)) {
        used.add(s.key);s.pos=place;taken.push(s.pos);
      } else available.push(s);
    }
    const cols=max(3,Math.ceil(sqrt(n*1.23))), rows=max(3,Math.ceil(n/cols)+1);
    const options=[];
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++) {
      options.push({x:.1+.8*(j+(i%2?.23:0))/(cols-.77), y:.145+.655*i/(rows-1)});
    }
    // Incremental farthest-point placement keeps large swarms quadratic.
    const scores=options.map(p=>taken.reduce((d,b)=>min(d,hypot(b.x-p.x,b.y-p.y)),2));
    for(const s of available) {
      let pick=0;
      for(let i=1;i<scores.length;i++)if(scores[i]>scores[pick])pick=i;
      s.pos=options[pick]; taken.push(s.pos);
      for(let i=0;i<scores.length;i++){
        const p=options[i];
        scores[i]=min(scores[i],hypot(s.pos.x-p.x,s.pos.y-p.y));
      }
    }
  }

  function arrange() {
    layout(true);
    for(const s of active) if(s.visible&&!s.pinned) cb.move?.(s.a.id,s.pos.x,s.pos.y,false);
    reset();
  }
  function pin(id,value) {
    const s=get(id);
    if(!s?.pos) return false;
    s.pinned=value==null?!s.pinned:!!value; s.custom=true;
    cb.move?.(s.a.id,s.pos.x,s.pos.y,s.pinned); interact(); return s.pinned;
  }
  function react(id,mood=null) {
    const s=get(id); if(!s)return;
    s.reaction=mood&&art.poses[mood]?mood:s.mood;
    s.until=now()+1.3; s.selectedAt=now(); interact();
  }
  function gesture(id,kind,mood,duration=3){
    const s=get(id);
    if(!s?.visible||s.a.status==='completed')return;
    const start=now();
    s.gesture={kind,start,mood};
    s.until=start+duration;s.reaction=mood;interact();
  }
  function attention(id) {
    const s=get(id);
    if(s) { s.selectedAt=now(); s.pulseAt=now(); interact(); }
  }
  function reset() {target={x:.5,y:.5,z:1};track=null;interact()}
  function center(id) {
    const s=id==null ? active.find(a=>a.key==='astra') : get(id);
    if(!s?.visible) return reset();
    target={...s.pos,z:target.z}; track=null; interact();
  }
  function follow(id) {
    if(id==null || !get(id)?.visible) {track=null;return}
    center(id); track=idOf(id); target.z=max(1.44,target.z);
  }
  function focus(ids) {
    const points=ids.map(get).filter(s=>s?.visible).map(s=>s.pos);
    if(!points.length)return reset();
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    target={x:(max(...xs)+min(...xs))/2,y:(max(...ys)+min(...ys))/2,
      z:clamp(.85/max(.35,max(...xs)-min(...xs)+.26,max(...ys)-min(...ys)+.27),.67,2.3)};
    track=null; interact();
  }
  function zoom(factor,anchor) {
    const z=clamp(target.z*factor,.5,4.5);
    if(anchor) {
      target.x+=(anchor.x/dims.w-.5)*(1/target.z-1/z);
      target.y+=(anchor.y/dims.h-.5)*(1/target.z-1/z);
      track=null;
    }
    target.z=z; interact();
  }

  function point(e) {const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
  function noticeAt(p){
    for(let i=active.length-1;i>=0;i--){
      const s=active[i];if(!s.visible||!s.screen?.notices) continue;
      for(const n of s.screen.notices)
        if(p.x>=n.x-1&&p.y>=n.y-2&&p.x<=n.x+n.w+1&&p.y<=n.y+n.h+2)return n;
    }
    return null;
  }
  function pick(p) {
    let best=null, score=Infinity;
    for(const s of active) {
      if(!s.visible || !s.screen) continue;
      const {x,y,r,label}=s.screen;
      const d=hypot(p.x-x,p.y-y)/max(20,r);
      if(d<1.68 && d<score){best=s; score=d}
      if(label && abs(p.x-label.x)<label.w/2 && abs(p.y-label.y)<label.h/2) return s;
    }
    return best;
  }
  function move(e) {
    if(drag&&e.pointerId!==drag.pointer)return;
    pointer=point(e);
    if(!drag) {
      const n=e.target===canvas?noticeAt(pointer):null;
      if(n){hover=null;canvas.style.cursor='pointer';canvas.title=n.hint;return}
      hover=e.target===canvas?pick(pointer):null;
      canvas.title=hover?.pinned?'Drag to pan. Unpin this star before moving it.':panHint;
      window.Gestures?.strokeHead(hover,pointer,now(),e.buttons);
      canvas.style.cursor=hover?'pointer':'grab';
      return;
    }
    const dx=pointer.x-drag.x,dy=pointer.y-drag.y;
    if(!drag.moved && hypot(dx,dy)<4) return;
    drag.moved=true;
    canvas.title='';
    canvas.style.cursor='grabbing';
    const a=drag.agent;
    if(a && !a.pinned) {
      a.pos={x:clamp(drag.origin.x+dx/(dims.w*cam.z),.04,.96),
             y:clamp(drag.origin.y+dy/(dims.h*cam.z),.06,.91)};
      a.custom=true;
    } else if(!a) {
      target.x=clamp(drag.origin.x-dx/(dims.w*cam.z),-.15,1.15);
      target.y=clamp(drag.origin.y-dy/(dims.h*cam.z),-.15,1.15);
      cam={...target};
    }
    interact();
  }
  function cancelDrag(){
    if(drag?.agent&&drag.moved){
      drag.agent.pos=drag.home;
      drag.agent.custom=drag.custom;
    }
    drag=null;pointer=null;hover=null;
    canvas.style.cursor='grab';
  }
  function down(e) {
    if(e.button!==0||drag)return;
    const p=point(e),notice=noticeAt(p),hit=notice?null:pick(p);
    // A click selects its original target. Only Shift at press time opts
    // into repositioning a star. All other drags belong to the camera.
    const agent=e.shiftKey&&hit&&!hit.pinned?hit:null;
    canvas.setPointerCapture(e.pointerId);
    hover=null;pointer=null;
    track=null; target={...cam};
    const offset=agent&&(window.StarVisits?.takeOffset?.(agent)||window.Exploration?.takeOffset(agent)||{x:0,y:0});
    const origin=agent?{
      x:(agent.drawPos??agent.pos).x+offset.x/(dims.w*cam.z),
      y:(agent.drawPos??agent.pos).y+offset.y/(dims.h*cam.z)
    }:{...cam};
    drag={...p,pointer:e.pointerId,agent,hit,notice,origin,home:agent?.pos,custom:agent?.custom,moved:false};
  }
  function up(e) {
    if(!drag||e.pointerId!==drag.pointer)return;
    const {agent:a,moved,origin,hit,notice}=drag;
    drag=null;pointer=null;hover=null;
    if(a && moved && !a.pinned) {
      // Walk back towards the starting position if a drop would obscure a face.
      const gap=(s)=>min(dims.w,dims.h)*.055+(a.screen.r+s.screen.r)/cam.z;
      const overlaps=p=>active.some(s=>s!==a && s.screen && s.visible &&
        hypot((s.pos.x-p.x)*dims.w,(s.pos.y-p.y)*dims.h)<gap(s));
      if(overlaps(a.pos)) {
        const end=a.pos;
        for(let i=1; i<=32; i++){
          const u=i/32;
          a.pos={x:end.x+(origin.x-end.x)*u, y:end.y+(origin.y-end.y)*u};
          if(!overlaps(a.pos)) break;
        }
      }
      cb.move?.(a.a.id,a.pos.x,a.pos.y,false);
    }
    if(!moved&&notice&&get(notice.agentId)?.screen?.notices?.some(n=>n.to===notice.to)){
      canvas.title='';cb.select?.(notice.to);
    }else if(!moved&&hit?.visible&&!window.Gestures?.choose(hit.a.id)){
      hit.selectedAt=now();cb.select?.(hit.a.id);
    }
    if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    canvas.style.cursor=hit||notice?'pointer':'grab';
    interact();
  }
  function menu(e) {
    e.preventDefault();
    const s=pick(point(e));
    if(s)cb.context?.(s.a.id,e.clientX,e.clientY);
  }
  function wheel(e) {
    e.preventDefault();
    zoom(exp(-clamp(e.deltaY,-250,250)*.00154),point(e));
  }

  function sky(c,t) {
    const {w,h,ui}=dims;
    c.fillStyle='#030318'; c.fillRect(0,0,w,h);
    const motion=opt.reduced ? 0 : opt.intensity;
    const px=(pointer?clamp(pointer.x/w-.5,-.5,.5):0)*motion;
    const py=(pointer?clamp(pointer.y/h-.5,-.5,.5):0)*motion;
    const xx=cam.x-.5, yy=cam.y-.5;
    const pad=.013+.012*(cam.z-1);
    // Nebula and distant stars share one texture. A second, sparse, nearer
    // dust plane moves faster than the nebula when the camera moves.
    if(skyImg.naturalWidth) {
      const ox=clamp(.016*xx+(.004*sin(t*.051)+px*.003)*motion,-pad,pad);
      const oy=clamp(.016*yy+(.004*cos(t*.048)+py*.003)*motion,-pad,pad);
      const intensity=clamp(opt.brightness*opt.nebula,0,3);
      c.globalAlpha=min(1,intensity);
      const cover=max(w/skyImg.naturalWidth,h/skyImg.naturalHeight)*(1+2*pad);
      const dw=skyImg.naturalWidth*cover,dh=skyImg.naturalHeight*cover;
      const background=[skyImg,(w-dw)*.5-w*ox,(h-dh)*.5-h*oy,dw,dh];
      c.drawImage(...background);
      if(intensity>1) {
        c.globalCompositeOperation='lighter';
        c.globalAlpha=min(1,(intensity-1)*.75);
        c.drawImage(...background);
        c.globalCompositeOperation='source-over';
      }
      c.globalAlpha=1;
    }
    c.fillStyle='#f2edff';
    const n=min(dust.length,round(opt.stars*(opt.quality==='low'?70:184)));
    for(let i=0;i<n;i++) {
      const d=dust[i], q=d.depth;
      const x=(d.x-.078*xx*q-px*.009*q)*w+motion*3*q*sin(.092*t+d.p);
      const y=(d.y-.078*yy*q-py*.009*q)*h+motion*4*q*cos(.055*t+d.p);
      const a=(.51+.36*motion*sin(t*(.42+.73*q)+d.p))*opt.brightness;
      c.globalAlpha=clamp(a*.83,0,1);
      const r=d.size*ui;
      if(i%26===0)art.spark(c,x,y,r*4,'#cbc2ff',.89);
      else c.fillRect(x,y,r,r);
    }
    c.globalAlpha=1;
    if(motion && opt.stars>0 && opt.brightness>0 && t%31>25 && t%31<26) {
      const q=t%31-25, x=w*(.8-.51*q), y=h*(.08+.23*q);
      const g=c.createLinearGradient(x,y,x+95*ui,y-43*ui);
      g.addColorStop(0,'#fbecff');g.addColorStop(1,'#e2ceff00');
      c.globalAlpha=sin(PI*q)*.68;
      c.strokeStyle=g;c.lineWidth=1.4*ui;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+95*ui,y-43*ui);c.stroke();
      c.globalAlpha=1;
    }
  }

  function connection(c,{a,b,time,backwards,seed,signals=[],sibling,expires},wall) {
    if(expires&&wall>=expires)return;
    const A=a.screen,B=b.screen;
    if(!A||!B||!a.visible||!b.visible)return;
    const dx=B.x-A.x,dy=B.y-A.y,len=hypot(dx,dy);
    const span=len-A.r*.93-B.r*.93;
    if(span<10)return;
    const k=clamp(dims.ui*sqrt(cam.z),.66,1.7);
    const start=A.r*.93,twist=(seed%2?1:-1),phase=(seed%101)*.062;
    const fresh=time>0&&wall>=time&&wall-time<3100;
    let traffic=0;
    for(const signal of signals){
      const age=wall-signal.time;
      if(age>=0&&age<18000)traffic+=(signal.kind==='message'?1:.71)*Math.exp(-age/5400);
    }
    const heat=clamp(traffic*.55,0,1);
    const motion=opt.reduced||sibling?0:opt.intensity;
    const crowded=active.length>10||opt.quality==='low';
    const focused=[a.id,b.id].includes(selected)||hover===a||hover===b;
    const intensity=c.globalAlpha*clamp((focused?.81:crowded?.36:a===leader?.57:.47)+heat*.58,0,1);
    const bend=min(span*.15,51*k)*twist;
    const x1=span*.31, y1=bend*(1+.12*motion*sin(sunset*.75+phase));
    const x2=span*.63, y2=-bend*(.8+.16*motion*cos(sunset*.65+phase));
    function pointAt(u){
      const v=1-u;
      return [3*v*v*u*x1+3*v*u*u*x2+u*u*u*span,3*v*v*u*y1+3*v*u*u*y2];
    }
    c.save();
    c.translate(A.x+dx*start/len,A.y+dy*start/len);c.rotate(Math.atan2(dy,dx));
    c.lineCap='round'; c.lineJoin='round';
    const tone=c.createLinearGradient(0,0,span,0);
    tone.addColorStop(0,a.color);tone.addColorStop(.34,a.color);tone.addColorStop(.68,b.color);tone.addColorStop(1,b.color);
    function draw(width,alpha,color=tone){
      c.strokeStyle=color;c.lineWidth=max(.45,width*k);c.globalAlpha=alpha*intensity;c.stroke();
    }
    function bead(x,y,r,color,power){
      r*=k;
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'#ffffff');g.addColorStop(.15,'#ffeefd');g.addColorStop(.27,color+'df');
      g.addColorStop(.55,color+'55');g.addColorStop(1,color+'00');
      c.fillStyle=g;c.globalAlpha=power*intensity;c.fillRect(x-r,y-r,2*r,2*r);
    }
    // A dark keyline protects the fibre through bright patches of nebula.
    c.beginPath();c.moveTo(0,0);c.bezierCurveTo(x1,y1,x2,y2,span,0);
    if(sibling){
      // Shared recent work has no directional traffic of its own.
      draw(5,.26,'#100d25');draw(5,.19);draw(1.65,.88);
      c.restore();return;
    }
    draw(5,.34,'#140f32');
    c.globalCompositeOperation='lighter';
    if(!crowded)draw(15+heat*16,.076+heat*.09);
    draw(7+heat*5,.19+heat*.12);draw(2.7+heat*2.2,.53);draw(1.1+.74*heat,.72,'#fff6ff');
    // Secondary fibres fork off the actual path and taper back into that
    // same relationship. No dangling branch claims a connection elsewhere.
    if(!crowded&&span>80*k){
      for(let i=0;i<2;i++){
        const t=.08+.43*i+.054*sin(phase+i*2);
        const [x,y]=pointAt(t),[endX,endY]=pointAt(t+.37);
        const lift=min(27*k,span*.075)*(i?1:-1)*twist;
        const [neckX,neckY]=pointAt(t+.18);
        const splitY=neckY+lift*.82;
        c.beginPath();c.moveTo(x,y);
        c.bezierCurveTo(x+span*.065,y+lift*.1,neckX-span*.06,splitY,neckX,splitY);
        c.bezierCurveTo(neckX+span*.065,splitY,endX-span*.07,endY,endX,endY);
        draw(4,.15);draw(1.1,.72);
        c.beginPath();c.moveTo(neckX,splitY);
        const [tx,ty]=pointAt(t+.29);
        c.quadraticCurveTo(neckX+span*.042,splitY,tx,ty);
        draw(.82,.49);
        bead(neckX,splitY,5.4,i?b.color:a.color,.78);
        bead(x,y,7.6,i?b.color:a.color,.88);
      }
    }
    // A moving packet follows each real report or peer handoff. It fades
    // with the original wall clock timestamp, independent of redraws.
    if(motion&&opt.speed>0){
      for(const signal of signals){
        const message=signal.kind==='message';
        const age=(wall-signal.time)/(message?3100:2450);
        if(age<0||age>=1)continue;
        const pt=signal.reverse?1-age:age;
        const [sx,sy]=pointAt(pt);
        const amp=smooth(min(age,1-age)*7)*min(1,motion);
        const tint=signal.reverse?b.color:a.color;
        for(let i=1;i<=6;i++){
          const [tx,ty]=pointAt(clamp(pt+(signal.reverse?1:-1)*i*.024,0,1));
          bead(tx,ty,(message?16:11)-i,tint,amp*(1-i/7)*.64);
        }
        bead(sx,sy,message?25:17,tint,amp);
      }
      const t=fresh?(wall-time)/3100:(sunset*(.128+.011*(seed%4))+phase)%1;
      const u=fresh&&backwards?1-t:t;
      const alpha=smooth(min(t,1-t)*9)*min(1,motion)*(fresh?1:.32);
      const [x,y]=pointAt(u);
      if(!crowded){
        const reach=min(.16,46*k/span),trail=c.createLinearGradient(x-span*reach,0,x+span*reach,0);
        trail.addColorStop(0,'#f6ffff00');trail.addColorStop(.5,'#f8ffff');trail.addColorStop(1,'#f6ffff00');
        c.beginPath();c.moveTo(0,0);c.bezierCurveTo(x1,y1,x2,y2,span,0);
        draw(fresh?4.7:2.45,.78*alpha,trail);
      }
      bead(x,y,fresh?19:12,u>.5?b.color:a.color,alpha*(fresh?1:.84));
    }
    c.restore();
  }

  function selection(c,s) {
    const {x,y,r}=s.screen, n=s.key==='astra'?r*1.85:r*2.15;
    c.save();
    c.translate(x,y);
    c.strokeStyle=s.color;
    c.lineWidth=max(1,dims.ui*1.4);
    c.globalAlpha=.86;
    for(const rad of [n,n*.90]){
      c.beginPath();c.arc(0,0,rad,.5*PI+.52,.5*PI+TAU-.52);c.stroke();
    }
    const phi=opt.reduced?0:.022*sin(s.time*.6);
    for(let i=0;i<4;i++) {
      const a=i*PI/2+phi;
      if(i===1)continue;
      c.save();c.rotate(a);
      const g=c.createRadialGradient(n,0,0,n,0,n*.205);
      g.addColorStop(0,'#fff');g.addColorStop(.22,s.color);g.addColorStop(1,s.color+'00');
      c.fillStyle=g;c.fillRect(n*.78,-n*.23,n*.45,n*.46);
      art.spark(c,n,0,n*.14,s.color); c.restore();
    }
    c.restore();
  }
  function badge(c,s,t) {
    if(!s.a.attention)return;
    const {x,y,r}=s.screen;
    const k=dims.ui;
    const rad=13*k*(opt.reduced?1:1+.044*sin(t*3.2));
    c.save();c.translate(x+r*1.85,y-r*1.4);
    c.fillStyle='#ffc041';
    c.strokeStyle='#fff3c8';
    c.lineWidth=1.48*k;
    c.beginPath();c.arc(0,0,rad,0,TAU);c.fill();c.stroke();
    c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#5c3004';
    c.font='800 '+round(20*k)+'px "Segoe UI", sans-serif';
    c.fillText('!',0,-.6*k);
    c.restore();
  }

  function unreadBadges(c,s){
    const p=s.screen;
    if(!p||!s.visible||s.a.status==='completed'||p.x<0||p.x>dims.w||p.y<0||p.y>dims.h)return;
    const direct=Number(s.a.unread)||0, group=Number(s.a.newGroup)||0;
    if(!(direct>0||group>0))return;
    const k=clamp(dims.ui,.85,1.25),h=28*k,gap=5*k;
    const pills=[];
    if(direct>0)pills.push({count:direct,to:s.id,kind:'direct'});
    if(group>0)pills.push({count:group,to:'@swarm',kind:'group'});
    let total=-gap;
    for(const n of pills){n.label=n.count>99?'99+':String(n.count);n.w=k*(38+9*n.label.length);total+=n.w+gap}
    let left=clamp(p.x-total*.5,7,dims.w-total-7);
    let top=max(7,p.y-p.r*1.42-h-6*k);
    const z=opt.zoomUI||1;
    if(top<100*z&&left<174*z)left=clamp(max(p.x+p.r*1.18,177*z),7,dims.w-total-7);
    if(top<79*z&&left+total>dims.w-165*z)left=clamp(min(p.x-p.r*1.18,dims.w-170*z)-total,7,dims.w-total-7);
    p.notices=[];
    c.save();
    c.font='700 '+round(14*k)+'px "Segoe UI",sans-serif';
    c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineCap='round';
    for(const n of pills){
      const team=n.kind==='group',w=n.w,cy=top+h/2;
      const hint=n.count+' unread '+n.kind+' message'+(n.count===1?'':'s')+' · '+(team?'Open swarm chat':'Chat with '+s.a.name);
      p.notices.push({x:left,y:top,w,h,to:n.to,agentId:s.id,hint});
      const over=pointer&&pointer.x>=left&&pointer.x<=left+w&&pointer.y>=top&&pointer.y<=top+h;
      c.beginPath();c.roundRect(left,top,w,h,h*.5);
      const light=team?'#86f3ff':'#ffc7ee';
      c.lineWidth=4*k;c.strokeStyle='#0a052ccc';c.stroke();
      const g=c.createLinearGradient(left,top,left+w,top+h);
      g.addColorStop(0,team?'#115573':'#732981');g.addColorStop(1,team?'#182f5b':'#422073');
      c.fillStyle=g;c.fill();
      c.lineWidth=(over?2:1.2)*k;c.strokeStyle=over?'white':light;c.stroke();
      c.fillStyle='#fff';c.fillText(n.label,left+(w+19*k)/2,cy+.2*k);
      c.save();c.translate(left+16*k,cy);c.scale(k,k);
      c.lineWidth=1.65;c.strokeStyle=light;
      if(team){
        for(const [x,y,r] of [[-3,-3,2.7],[4,-2,2.15]]){
          c.beginPath();c.arc(x,y,r,0,TAU);c.stroke();
        }
        c.beginPath();c.moveTo(-8,5.5);c.bezierCurveTo(-8,-.3,2,-.3,2,5.5);
        c.moveTo(3,1.6);c.quadraticCurveTo(8,1.6,8,5.5);c.stroke();
      }else{
        c.beginPath();c.roundRect(-7.3,-5.2,14.6,10.6,2);c.stroke();
        c.beginPath();c.moveTo(-6.7,-3.8);c.lineTo(0,1);c.lineTo(6.7,-3.8);c.stroke();
      }
      c.restore();
      left+=w+gap;
    }
    c.restore();
  }

  function caption(c,s,fade) {
    const p=s.screen, central=s===leader;
    const many=active.length>10, isSelected=s.id===selected && opt.selection;
    const k=dims.ui*clamp(cam.z**.35,.86,1.3);
    const font=max(11,k*(many?16:central?26:20));
    const x=p.x+(s.key==='orion'?-.49*p.r:s.key==='sol'?.035*p.r:0);
    const offset=central?1.224:s.key==='sage'?1.35:s.key==='lyra'||s.key==='sol'?1.43:1.24;
    const y=p.y+p.r*offset+font*.8;
    const typing=s.a.typing_reply&&s.a.typing_until>Date.now()/1000;
    const activity=BreakStatus.read(s.a);
    const role=typing||activity||(!many && central && s.a.role && s.a.role.length);
    const roleFont=max(11,((typing||activity)&&!central?15:20)*k);
    const cell=dims.w*cam.z*.77/max(3,Math.ceil(sqrt(active.length*1.23)));
    const maxW=min(dims.w*(central?.54:.42),many && !isSelected ? max(26,cell-11*k) : max(98,(central?306:226)*k));
    c.save();
    c.textAlign='center';c.textBaseline='middle';
    c.font='600 '+round(font+1*k)+'px "Segoe UI", sans-serif';
    let name=String(s.a.name||s.a.id);
    const trim=(t,w)=>{
      if(c.measureText(t).width<=w)return t;
      let l=t.slice(0,32);
      while(l.length && c.measureText(l+'…').width>w)l=l.slice(0,-1);
      return l+'…';
    };
    const badge=s.a.showMood&&maxW>=font*2.5?font*1.02:0;
    const bond=s.a.rapport, heart=bond&&maxW>=font*3.7?font:0;
    const tail=heart?heart+6*k:0, extra=(badge?badge+6*k:0)+tail;
    const indicator=s.visible && maxW>font*2.7 ? font*(activity?1.2:.78):0;
    name=trim(name,maxW-extra-indicator);
    const tw=c.measureText(name).width+extra+indicator;
    p.label={x,y,w:tw+23*k,h:font*1.6};
    c.globalAlpha*=fade;
    let roleText='', roleWidth=0;
    if(role){
      c.save();c.font='400 '+round(roleFont)+'px "Segoe UI", sans-serif';
      roleText=typing?'Typing…':trim(activity?.label||String(s.a.role),maxW);
      roleWidth=c.measureText(roleText).width+28*k;c.restore();
    }
    const width=max(tw+(isSelected?42:many?8:26)*k,roleWidth);
    const h=font*1.61+(role?roleFont*1.16:0);
    c.fillStyle= isSelected ? '#1b0c32b7':central?'#110b25ac':'#08061994';
    c.beginPath();c.roundRect(x-width/2,y-font*.79,width,h,min(h/2,27*k));c.fill();
    c.fillStyle='#f9f7ff';
    c.fillText(name,x+(indicator-extra)*.5,y);
    if(indicator){
      const dx=x-tw/2+indicator*(activity?.4:.31);
      const phase=phaseOf(s.a);
      c.save();c.fillStyle=activity?.color||phaseColors[phase]||'#68f1c6';
      c.shadowColor=c.fillStyle;c.shadowBlur=4;
      if(activity){
        c.translate(dx-font*.5,y-font*.5);c.scale(font/24,font/24);
        c.strokeStyle=activity.color;c.lineWidth=2.4;c.lineCap=c.lineJoin='round';c.stroke(activity.path);
      }else{c.beginPath();c.arc(dx,y,font*.201,0,TAU);c.fill()}
      c.restore();
      if(hover===s&&pointer&&abs(pointer.x-dx)<font*.6&&abs(pointer.y-y)<font*.7){
        const text=publicState(s.a);
        c.save();c.font='600 '+max(12,round(k*16))+'px "Segoe UI",sans-serif';
        const width=c.measureText(text).width+18, height=max(22,27*k);
        const tx=clamp(dx,width/2+2,dims.w-width/2-2);
        const ty=y+h+font+height/2<dims.h?y+h+font:y-2*font;
        c.fillStyle='#130f26';c.strokeStyle=phaseColors[phase];c.lineWidth=1;
        c.beginPath();c.roundRect(tx-width/2,ty-height/2,width,height,9);c.fill();c.stroke();
        c.fillStyle='#fff';c.fillText(text,tx,ty);c.restore();
      }
    }
    if(badge){
      c.save();c.translate(x+tw*.5-badge-tail,y-badge*.5);c.scale(badge/24,badge/24);
      c.strokeStyle=s.color;c.lineWidth=1.9;c.lineJoin=c.lineCap='round';
      c.stroke(art.moodMark(!s.visible||s.a.status==='completed'?'resting':s.a.mood).path);c.restore();
    }
    if(heart){
      const score=bond.score, cx=x+tw*.5-heart*.5;
      const color=({Distant:'#a5b3ca',Guarded:'#96c6ff','Getting acquainted':'#dfdaff',Friendly:'#ffafd5',Warm:'#ff85ae','Very fond':'#ff648f'})[bond.level]||'#dbd4fb';
      const fill=({Distant:0,Guarded:0,'Getting acquainted':.16,Friendly:.45,Warm:.7,'Very fond':1})[bond.level]||0;
      c.save();c.translate(cx-heart/2,y-heart/2);c.scale(heart/24,heart/24);
      c.strokeStyle=c.fillStyle=color;c.lineWidth=2.2;c.lineJoin='round';c.lineCap='round';
      c.beginPath();c.moveTo(12,21);c.bezierCurveTo(-8,8,6,-2,12,6.5);c.bezierCurveTo(18,-2,32,8,12,21);
      c.closePath();c.stroke();c.save();c.clip();c.fillRect(0,21-18*fill,24,19);c.restore();
      if(score<0){
        c.beginPath();c.moveTo(8,11);c.lineTo(16,11);c.stroke();
        if(bond.level==='Distant'){c.beginPath();c.moveTo(11,7);c.lineTo(14,10);c.lineTo(10,13);c.lineTo(13,17);c.stroke()}
      }
      c.restore();
      if(hover===s&&pointer&&abs(pointer.x-cx)<heart*.96&&abs(pointer.y-y)<heart*.92){
        c.save();c.font='600 '+round(max(12,16*k))+'px "Segoe UI",sans-serif';
        const hint=bond.level+'  '+(score>0?'+':'')+score;
        const hw=c.measureText(hint).width+22*k,hh=max(23,30*k);
        const tx=clamp(cx,hw/2+2,dims.w-hw/2-2),ty=y+font+h+hh*.5<dims.h?y+font+h:y-font*1.9;
        c.fillStyle='#161029';c.strokeStyle=color;c.lineWidth=1;
        c.beginPath();c.roundRect(tx-hw/2,ty-hh/2,hw,hh,hh*.42);c.fill();c.stroke();
        c.fillStyle=color;c.fillText(hint,tx,ty);c.restore();
      }
    }
    if(role) {
      c.font='400 '+round(roleFont)+'px "Segoe UI", sans-serif';
      c.fillStyle=typing?'#8bf1da':activity?.color||s.color; c.fillText(roleText,x,y+font*1.03);
    }
    if(s.pinned) {
      c.save();c.translate(x+tw*.5+10*k,y);c.rotate(.43);c.scale(k,k);
      c.strokeStyle=s.color;c.lineWidth=1.6;c.beginPath();
      c.moveTo(-3,-5);c.lineTo(3,-5);c.lineTo(4,0);c.lineTo(-4,0);c.closePath();
      c.moveTo(0,0);c.lineTo(0,6);c.stroke();c.restore();
    }
    c.restore();
  }

  function formation(c,s,q,alpha) {
    const {x,y,r}=s.screen;
    c.save(); c.translate(x,y);
    const n=min(86,round(48*opt.particles));
    for(let i=0;i<n;i++){
      const z=s.dots[i],a=z.angle+q*(.7+z.rate*1.2),d=r*(.61+q*(1.1+z.r*2.4));
      const xx=cos(a)*d,yy=sin(a)*d;
      c.globalAlpha=clamp(alpha*(.45+z.r),0,1);
      if(i%7===0) art.spark(c,xx,yy,z.size*3.5*dims.ui,s.color);
      else {c.fillStyle=i%3?s.color:'#fff';c.fillRect(xx,yy,z.size*1.41,z.size*1.41)}
    }
    c.restore();
  }

  // All moving objects use the same normalised Universe coordinates.
  function projectPoint(x,y,{w,h},camera) {
    return {x:w*(.5+camera.z*(x-camera.x)),y:h*(.5+camera.z*(y-camera.y))};
  }

  function settle(s,dt) {
    // Interpolate only what is drawn. Saved positions remain exact and a
    // pointer drag must respond immediately, without a trailing animation.
    if(!s.drawPos || opt.reduced || !opt.intensity || !opt.speed || drag?.agent===s){
      s.drawPos={...s.pos};return;
    }
    const mix=1-exp(-9*dt);
    for(const axis of ['x','y']){
      const delta=s.pos[axis]-s.drawPos[axis];
      s.drawPos[axis]=abs(delta)<.0001?s.pos[axis]:s.drawPos[axis]+delta*mix;
    }
  }

  function project(s,t) {
    if(s.departure){Departures.project(s,t,dims);return}
    const {w,h,scale}=dims;
    const drift=s.pinned || drag?.agent===s ? 0 : scale;
    const shrink=min(1,sqrt(6.7/max(1,active.length)));
    const radius=s===leader?max(64,s.b.radius):leader?min(40,s.b.radius):s.b.radius;
    const r=radius*scale*cam.z*max(.3,opt.size)*shrink;
    s.screen=projectPoint(s.drawPos.x+s.x*drift/w,s.drawPos.y+s.y*drift/h,dims,cam);
    s.screen.r=r;
  }

  function creature(c,s,t) {
    const {w,h}=dims, {x,y,r}=s.screen;
    if(x<-r*4 || y<-r*4 || x>w+r*4 || y>h+r*4) return;
    const enter=opt.reduced?1:smooth((t-s.formed-.08)/.95);
    const exit=opt.reduced?1:s.vanish?smooth((s.vanish-t)/(s.departure?2.45:.92)):1;
    const alpha=enter*exit;
    const pulse=opt.reduced?0:clamp((s.until-t)/1.16,0,1);
    const celebrate=s.current==='accomplished' && pulse;
    c.save();
    if(s===leader&&active.length>1&&alpha>.01) {
      const aura=c.createRadialGradient(x,y,r*.74,x,y,r*2.24);
      aura.addColorStop(0,s.color+'62');aura.addColorStop(.45,s.color+'22');aura.addColorStop(1,s.color+'00');
      c.globalAlpha=alpha;c.fillStyle=aura;c.fillRect(x-2.24*r,y-2.24*r,4.48*r,4.48*r);
    }
    if(opt.selection && s.id===selected && s.visible && alpha>.8) selection(c,s);
    c.globalAlpha=alpha*(s.visible && s.a.status==='completed'?.77:1);
    const radius=r*(.47+.53*alpha)*(hover===s && !opt.reduced?1.036:1);
    const resting=!s.visible || s.a.status==='completed';
    if(resting || window.Exploration?.napping(s)){
      const p=art.poses.resting;
      art.render(c,{...s,current:'resting',pose:p,blink:0,gazeX:0,gazeY:0},x,y,radius,opt);
      if(!resting)Exploration.paint(c,s,t);
      if(s.departure)Departures.paint(c,s,t);
    }else{
      const solo=!s.gesture&&opt.soloPlay&&window.Exploration?.solo?.(s);
      const g=s.gesture||solo;
      const u=g?clamp((t-g.start)/(g.duration||3),0,1):0;
      const motion=!opt.reduced&&opt.intensity>0;
      const spin=motion&&g?.kind==='spin'?TAU*smooth(u):0;
      const hop=motion&&g?.kind==='bounce'?radius*.83*abs(sin(3*PI*u))*(1-u):0;
      let appearance=window.StarVisits?.appearance(s)||window.Flybys?.appearance(s,t)||s;
      if(solo&&opt.expressions&&art.poses[g.mood]){
        const blend=smooth(min(u,1-u)*6),target=art.poses[g.mood];
        const pose=s.pose.map((v,i)=>v+(target[i]-v)*blend);
        appearance={...s,pose,current:g.mood};
      }
      if(spin)appearance={...appearance,roll:s.roll+spin};
      art.render(c,appearance,x,y-hop,radius,opt);
      if(g)window.Gestures?.paint(c,s,t,opt,g);
    }
    c.globalAlpha=1;
    if(alpha<1 && !opt.reduced && !s.departure) formation(c,s,1-alpha,sin(alpha*PI));
    if(celebrate)formation(c,s,1-pulse,sin(pulse*PI));
    caption(c,s,smooth((alpha-.48)*2.04));
    if(s.visible)badge(c,s,t);
    c.restore();
  }

  function drawPortraits() {
    for (const p of portraits) {
      const {cv,c,id}=p;
      const b=cv.getBoundingClientRect(), w=b.width,h=b.height;
      if(w<=0 || h<=0 || b.right<=0||b.bottom<=0||b.left>=innerWidth||b.top>=innerHeight) continue;
      const dpr=fit(cv,w,h);
      c.setTransform(dpr,0,0,dpr,0,0);
      c.clearRect(0,0,w,h);
      const s=get(id);
      if(s){
        const resting=cv.closest('#resting');
        art.avatar(c,resting?{...s,current:'resting',pose:art.poses.resting,blink:0,gazeX:0,gazeY:0}:s,w,h,opt);
      }
    }
  }

  function frame(timestamp) {
    anim=requestAnimationFrame(frame);
    if(document.hidden || suspended) return;
    if(resizePending) resize();
    if(!dims || resizePending) return;
    const t=timestamp/1000;
    const fps=opt.reduced?3:min(opt.quality==='low'?30:120,max(5,opt.fps||60));
    if(!dirty && t-last<1/fps-.0015)return;
    const dt=last?clamp(t-last,0,.1):.02;
    last=t;
    sunset+=opt.reduced?0:dt*opt.speed;
    const mix=opt.reduced?1:1-exp(-10*dt);
    for(const s of active)settle(s,dt);
    if(track && get(track)?.visible) {
      const s=get(track);
      target.x=s.drawPos.x+s.x*dims.scale/dims.w; target.y=s.drawPos.y+s.y*dims.scale/dims.h;
    }
    for(const k of ['x','y','z'])cam[k]+=(target[k]-cam[k])*mix;
    active=active.filter(s=>s.visible || s.vanish>t);
    const visibleSlots=new Set(active);
    for(const p of portraits) {
      const s=get(p.id);
      if(s && p.cv.clientWidth>0)visibleSlots.add(s);
    }
    for(const s of visibleSlots) {
      const aim=t-s.chatAt<1.8?get(s.partner)?.screen:pointer;
      const origin=s.screen;
      const dx=(aim&&origin)?clamp((aim.x-origin.x)/180,-1,1):0;
      const dy=(aim&&origin)?clamp((aim.y-origin.y)/180,-1,1):0;
      art.tick(s,dt,t,opt,dx,dy);
    }
    for(const s of active) project(s,t);
    // Reading a profile doesn't interrupt a break. New activity, tracking
    // and direct interaction still wake the star.
    const moving=drag?.agent&&drag.moved?drag:null;
    window.Exploration?.frame(active,t,dims,opt,{hover,drag:moving,pointer:drag?null:pointer,track,leader});
    window.StarVisits?.frame(active,t,dims,opt,moving,cam);
    BreakStatus.sync(active);
    sky(ctx,sunset);
    window.Flybys?.frame(ctx,t,active,dims,opt,cam);
    if(opt.links) {
      const ms=Date.now();
      for(const link of relations){
        const fade=(window.StarVisits?.linkOpacity?.(link.a,link.b)??1)*
          (window.Exploration?.linkOpacity?.(link.a,link.b)??1);
        if(fade<=0)continue;
        ctx.save();ctx.globalAlpha*=fade;
        connection(ctx,link,ms);
        ctx.restore();
      }

    }
    for(const s of active) creature(ctx,s,t);
    Departures.lounge(ctx,t,dims,opt);
    window.StarVisits?.paint(ctx,dims);
    for(const s of active)unreadBadges(ctx,s);
    window.WorkSignals?.frame(t,active,dims,opt);
    if(dirty || t-lastPortrait>1/30-.0015){ drawPortraits(); lastPortrait=t; }
    dirty=false;
  }
  window.Cosmos={projectPoint,mount,update,destroy,zoom,center,follow,focus,pin,arrange,react,attention,gesture,reset,
    suspend(value=true){suspended=value;last=0;requestResize()},
    canGiveFeedback(id){
      const s=get(id);
      return !!(s?.visible&&!s.gesture&&!drag&&!window.StarVisits?.busy(s)&&!window.Flybys?.busy(s));
    },
    position(id){const s=get(id); return s?.pos?{...s.pos,pinned:s.pinned}:null}
  };
})();
