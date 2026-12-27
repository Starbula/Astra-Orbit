/* Ephemeral visual feedback. Never change a worker, its messages or rapport. */
window.Distraction=(()=>{
  'use strict';
  const minute=60000;
  let sessionId=null, bursts=new Map(), expiryTimer, notice;

  function active(id){
    const burst=bursts.get(id);
    return !!burst&&!burst.dismissed&&burst.until>Date.now();
  }

  function paint(){
    if(typeof document==='undefined')return;
    for(const row of document.querySelectorAll('#active .agentRow')){
      row.classList.toggle('hasDistraction',active(row.dataset.id));
    }
    const panel=document.querySelector('#right');
    const show=panel&&!panel.hidden&&!panel.classList.contains('details')&&
      !panel.classList.contains('group')&&active(selected);
    if(!show){notice?.remove();notice=null;return}
    if(notice?.dataset.agent===selected)return;
    notice?.remove();
    notice=document.createElement('section');
    notice.id='distractionNotice';
    notice.dataset.agent=selected;
    notice.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">'+
      '<circle cx="12" cy="12" r="9.5"/><path d="M7 8l3 1m4 0 3-1M9 11v1m6-1v1m-6 5q2-3 6-1"/></svg>'+
      '<div role="status"><strong>Distracted · Simulated</strong><p>Several messages arrived in a row. Try giving this agent a minute to focus.</p></div>'+
      '<button type="button" aria-label="Dismiss distraction suggestion" title="Dismiss">'+icon('x',18)+'</button>';
    notice.querySelector('button').onclick=()=>{
      const burst=bursts.get(selected);
      if(burst)burst.dismissed=true;
      paint();
    };
    document.querySelector('#tabs').after(notice);
  }

  // The last message may be followed by a quiet minute with no new snapshots.
  function scheduleExpiry(){
    clearTimeout(expiryTimer);
    let first=Infinity;
    const now=Date.now();
    for(const [id,burst] of bursts){
      if(burst.until<=now)bursts.delete(id);
      else first=Math.min(first,burst.until);
    }
    if(first<Infinity)expiryTimer=setTimeout(scheduleExpiry,Math.ceil(first-now));
    paint();
  }

  function sync(snapshot,preview){
    const archived=snapshot.sessions?.some(s=>s.id===snapshot.session&&s.archived);
    const session=preview||archived?null:snapshot.session;
    if(!session||session!==sessionId)bursts.clear();
    sessionId=session;
    if(!session){scheduleExpiry();return}
    const now=Date.now(), workers=new Map(), seen=new Set();
    for(const a of snapshot.agents){
      if(a.status!=='working'||a.displayStatus&&a.displayStatus!=='working'||a.inferred)continue;
      workers.set(a.id,{started:(a.started||0)*1000,count:0,last:0});
    }
    for(const m of snapshot.messages){
      if(m.sender!=='@user'||m.group||m.targets?.length!==1)continue;
      const worker=workers.get(m.targets[0]),time=m.time*1000;
      if(!worker||!Number.isFinite(time)||time<worker.started||time<=now-minute||time>now)continue;
      if(m.id!=null&&seen.has(m.id))continue;
      if(m.id!=null)seen.add(m.id);
      worker.count++;
      worker.last=Math.max(worker.last,time);
    }
    const next=new Map();
    for(const [id,worker] of workers){
      const old=bursts.get(id);
      // Once triggered, keep the cue for a minute after the latest message,
      // even as the first messages leave the rolling count.
      const continuing=old&&old.started===worker.started&&old.until>now;
      if(!continuing&&worker.count<5)continue;
      next.set(id,{started:worker.started,
        until:Math.max(continuing?old.until:0,worker.last+minute),
        dismissed:!!(continuing&&old.dismissed)});
    }
    bursts=next;
    scheduleExpiry();
  }
  return {sync,active,paint};
})();
