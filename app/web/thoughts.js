/* Use only short, public reports. Never inspect conversations or command output. */
window.WorkSignals=(()=>{
 const has=v=>typeof v==='string'&&v.trim();
 function expression(a,snap,demo){
  const make=(mood,reason,source='Mapped from status')=>({mood,reason,source:demo?'Visual preview':source});
  const st=a.displayStatus||a.status;
  if(!a.inferred&&a.mood&&Object.hasOwn(StellarArt.poses,a.mood)&&has(a.reason))return make(a.mood,a.reason,'Agent report');
  if(!demo&&prefs.reportedOnly)return make('neutral',a.activity||a.task||'No expression reported.','Unreported');
  if(a.inferred)return make('resting',a.reason||'No recent contact.','Inferred from contact');
  const reason=a.reason||a.need||a.activity||a.task;
  if(st==='blocked'||a.blockers?.length&&st==='working')
    return make('concerned',a.blockers?.[0]||reason||'Work is blocked.','Reported blocker');
  if(st==='interrupted')return make('disappointed',reason||'This assignment was interrupted.');
  if(st==='failed')return make('concerned',reason||'The assignment failed.');
  if(st==='completed')return make('accomplished',reason||'The assignment is complete.');
  if(st==='paused'||st==='disconnected')return make('resting',reason||'Work is paused.');
  if(a.attention||st==='waiting')return make(a.dependencies?.length&&!a.attention?'patient':'waiting',a.need||reason||'Waiting for a response.');
  if(st==='idle')return make('relaxed',reason||'No open task reported.');
  const ev=(snap?.events||[]).filter(e=>e.agent===a.id&&e.time>=(a.started||0)&&
    !['ack','message','collaboration','registered','reconnected','assignment','decision','request'].includes(e.type)).slice(-5);
  const last=ev.at(-1);
  if(last){
   const type=String(last.type).replace(/[\s-]+/g,'_').toLowerCase();
   const failed=e=>e.severity==='error'||/^(error|(test|tests|build|compile)[ _-]failed)$/i.test(e.type);
   let mood=failed(last)?(ev.filter(failed).length>1?'frustrated':'concerned'):
    ({investigation:'curious',investigating:'curious',research:'curious',discovery:'inspired',conflict:'confused',
     retry:'determined',resolved:'relieved',build_passed:'happy',test_passed:'happy',tests_passed:'happy',
     build_success:'happy',milestone:'excited',review:'thinking',debugging:'thinking'})[type];
   if(mood&&typeof mood==='string')return make(mood,last.text,'Mapped from '+type.replaceAll('_',' '));
  }
  return make('focused',reason||'Working on the assigned task.');
 }
 function clean(text){
  if(!has(text)||/[\x00-\x09\r\n]|https?:|[a-z]:\\|\\\\|\x60{3}|(?:secret|passw(?:or)?d|api[_ -]?key|cookie|bearer|credential|token|private key)\b|\S{54,}/i.test(text))return '';
  let line=text.trim().replace(/\s+/g,' ');
  if(line.length>143)line=line.slice(0,139).replace(/\s+\S*$/,'')+'…';
  return line;
 }
 function signal(a){
  if(!a||ended(a))return null;
  const text=clean(a.attention&&a.need)||clean(a.public_summary)||clean(a.activity)||clean(a.task);
  if(!text)return null;
  return {a,text,key:JSON.stringify([a.id,a.board,a.started,text])};
 }
 let board='',current=null,due=0,until=0,scan=0,seen=new Set(),last='',side=null;
 let held=false,release=false,lastBatch=null;
 const pending=[];
 const bubble=document.querySelector('#thought');
 bubble.tabIndex=0;
 bubble.setAttribute('role','button');
 function visit(e){
   if(bubble.hidden||!current||!state||state.session!==board||!agent(current.a.id))return;
   const selection=getSelection();
   if(e.type==='click'&&selection&&!selection.isCollapsed&&bubble.contains(selection.anchorNode))return;
   const id=current.a.id;
   e.preventDefault();e.stopPropagation();
   // Opening chat changes the sky width. Keep the current thought attached
   // to its star while the panel slides in, even when focus leaves the bubble.
   current.visited=true;
   held=release=false;
   bubble.className='';
   until=Math.max(until,performance.now()/1000+6);
   select(id);
   if(e.type==='keydown')Chat.focus();
 }
 bubble.addEventListener('click',visit);
 bubble.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')visit(e)});
 bubble.addEventListener('focus',()=>{if(current){held=true;release=false;bubble.className='held'}});
 bubble.addEventListener('blur',()=>{if(held){held=false;release=true;bubble.className=''}});
 bubble.addEventListener('pointerenter',()=>{
   if(!current||bubble.hidden)return;
   held=true;release=false;lastBatch=null;bubble.className='held';
 });
 bubble.addEventListener('pointerleave',()=>{
   if(!held)return;
   held=false;release=true;bubble.className='';
 });
 function enqueue(active){
   if(lastBatch===state)return;
   lastBatch=state;
   for(const s of active){
     if(!s.visible||!s.screen)continue;
     const item=signal(s.a);
     if(!item||seen.has(item.key)||pending.some(q=>q.key===item.key))continue;
     pending.push({...item,queued:true,screen:{...s.screen}});
     if(pending.length>100)pending.shift();
   }
 }
 function hide(){
  const el=$('#thought');if(!el)return;
  held=release=false;el.hidden=true;el.className='';current=side=null;
 }
 function frame(t,active,dims,opt){
  if(!state||!opt.bubbles||!visible||!$('#shade').hidden||!$('#feed').hidden||!$('#board').hidden||offline){
   if(current)hide();due=t+2.2;return;
  }
  if(board!==state.session){board=state.session;pending.length=0;seen.clear();last='';hide();due=t+1.8;scan=0}
  // A held or queued thought must never attach to the next job when
  // the same worker ID returns. Keep recent thoughts only for this run.
  const belongs=item=>{
    const worker=agent(item.a.id);
    return worker && !ended(worker) && worker.board===item.a.board && worker.started===item.a.started;
  };
  if(current&&!belongs(current)){hide();due=t+1.5}
  while(pending.length&&!belongs(pending[0]))pending.shift();
  if(held||release){
    enqueue(active);
    if(held)return;
    release=false;until=current?.visited?Math.max(until,t+1.3):t+1.3;
    if(pending.length)due=t+1.8;
    if(current)current.released=true;
  }
  if(current){
    const s=active.find(s=>s.id===current.a.id&&s.visible);
    if(current.visited||current.released||current.queued){
      if(t>=until){hide();if(pending.length)due=t+.55;return}
      if(current.released&&!opt.reduced&&until-t<.44)bubble.className='leave';
      if((current.visited||!current.released)&&s?.screen)place(s,active,dims,opt,t);
      return;
    }
    if(t>=until||!s||signal(s.a)?.key!==current.key||s.a.mood!==current.a.mood||s.a.showMood!==current.a.showMood){
      if(t<until)due=Math.min(due,t+1.6);
      hide();return;
    }
    if(s.screen)place(s,active,dims,opt,t);
    return;
  }
  if(t<due||t<scan)return;
  scan=t+.85;
  const choices=active.filter(s=>s.visible&&!Exploration.busy(s)&&!StarVisits.busy(s)&&s.screen&&s.screen.x>0&&s.screen.x<dims.w&&s.screen.y>0&&s.screen.y<dims.h)
   .map(s=>signal(s.a)).filter(d=>d&&!seen.has(d.key));
  if(!choices.length&&!pending.length)return;
  choices.sort((a,b)=>Number(!!b.a.attention)-Number(!!a.a.attention)||Number(a.a.id===last)-Number(b.a.id===last)||(b.a.seen||0)-(a.a.seen||0));
  current=pending.shift()||choices[0];last=current.a.id;
  if(seen.size>300)seen.delete(seen.values().next().value);
  seen.add(current.key);
  const el=$('#thought'),a=current.a;
  const speaker=active.find(s=>s.id===a.id&&s.visible);
  const earlier=current.queued&&(!speaker||signal(speaker.a)?.key!==current.key);
  el.querySelector('b').textContent=a.name+'  ·  '+(earlier?'Earlier update':cap(a.showMood?a.mood:a.displayStatus||a.status));
  el.querySelector('span').textContent=current.text;
  el.title='Open chat with '+a.name;
  el.setAttribute('aria-label',el.title+'. '+current.text);
  el.style.setProperty('--aura',a.color||colours[a.creature]||'#c6a5ff');
  el.className=opt.reduced?'still':'enter';el.hidden=false;
  if(!preview&&!session()?.archived&&el.getBoundingClientRect().width>0){
    call('bubble_shown',{session:state.session,id:a.id,text:current.text,started:a.started})
      .catch(()=>toast('This work bubble could not be saved in Activity.'));
  }
  until=t+Math.min(9,4+current.text.length/28);
  due=t+Math.max(12,Number(opt.bubbleInterval)||25);
  if(!speaker&&current.screen){
    el.style.transform='translate3d(18px,116px,0)';
    for(const dot of el.querySelectorAll('i'))dot.hidden=true;
  }else if(speaker)place(speaker,active,dims,opt,t);
 }
 function place(s,active,dims,opt,t){
  const el=$('#thought'),box=s.screen,z=opt.zoomUI||1;
  const X=box.x/z,Y=box.y/z,R=box.r/z,W=dims.w/z,H=dims.h/z;
  if(X<0||Y<0||X>W||Y>H){hide();return}
  const w=el.offsetWidth,h=el.offsetHeight;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const options=[[X+R*1.25+16,Y-R*.83-h],[X-R*1.25-16-w,Y-R*.83-h],[X-w/2,Y-R*1.55-h-25],
   [X+R*1.47+25,Y-h/2],[X-R*1.47-25-w,Y-h/2],[X-w/2,Y+R*1.6+63]];
  let best;
  options.forEach(([ox,oy],index)=>{
    const x=clamp(ox,14,W-w-14),y=clamp(oy,12,H-88-h);
    let penalty=Math.abs(x-ox)+Math.abs(y-oy)+index*4+(index===side?-65:0);
    if(x<198&&y<102)penalty+=300;
    if(x+w>W-176&&y<80)penalty+=1200;
    for(const q of active){
     if(!q.screen||!q.visible)continue;
     for(const n of q.screen.notices||[]){
      if(x<(n.x+n.w)/z+5&&x+w>n.x/z-5&&y<(n.y+n.h)/z+5&&y+h>n.y/z-5)penalty+=5000;
     }
     const a=q.screen.x/z,b=q.screen.y/z,r=q.screen.r/z;
     if(x<a+r*1.65&&x+w>a-r*1.65&&y<b+r*1.6+39&&y+h>b-r*1.2)penalty+=q===s?2500:450;
    }
    if(!best||penalty<best.penalty)best={x,y,index,penalty};
  });
  side=best.index;
  const {x,y}=best;
  el.style.transform='translate3d('+x+'px,'+y+'px,0)';
  const px=clamp(X-x,19,w-19),py=clamp(Y-y,14,h-14);
  const dx=X-x-px,dy=Y-y-py,dist=Math.max(1,Math.hypot(dx,dy));
  for(let k=0;k<2;k++){
    const dot=el.children[2+k],len=22+k*14;
    dot.style.left=(px+dx/dist*len)+'px';dot.style.top=(py+dy/dist*len)+'px';
    dot.hidden=dist-len<R*.87;
  }
  if(!opt.reduced&&until-t<.44)el.className='leave';
 }
 return {frame,expression,signal,speaking:id=>current?.a.id===id&&!bubble.hidden};
})();
