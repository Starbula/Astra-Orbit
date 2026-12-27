/* Temporary labels for visible animation only. Keep the worker's reported
   status and mood in the snapshot, including during a long paired walk. */
window.BreakStatus=(()=>{
  'use strict';
  const activities={
    play:['Playing','#ffadea','M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z'],
    roam:['Wandering','#70e4ff','M4 18C1 10 20 15 20 7C20 1 10 3 10 7C10 11 15 10 15 7M2 17l3 4 3-4'],
    nap:['Napping','#c1afff','M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11M15 3v5m-2.5-2.5h5'],
    watch:['Watching','#95caff','M2 12q10-15 20 0-10 15-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'],
    chase:['Chasing','#ffd18c','M5 7h5M2 12h7M5 17h5M13 6l8 6-8 6 2-6Z'],
    meeting:['Meeting up','#ffbe80','M2 12h7M5 8l4 4-4 4m17-4h-7m4-4-4 4 4 4'],
    chat:['Chatting','#fface2','M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M7 10h.1m5 0h.1m5 0h.1'],
    leading:['Leading','#ffda85','M3 11 21 3l-8 18-2-8-8-2Zm8 2L21 3'],
    following:['Following','#8ff2d4','M4 5l7 7-7 7M13 5l7 7-7 7'],
    space:['Cooling off','#ff9986','M3 6h11a2 2 0 1 0-2-2M2 11h17a2 2 0 1 0-2-2M5 16h9a2 2 0 1 1-2 2'],
    returning:['Returning','#b2ccff','M9 4 3 10l6 6M3 10h12a5 5 0 0 1 0 10h-3']
  };
  const icons=new Map(Object.entries(activities).map(([key,[label,color,d]])=>
    [key,{key,label,color,d,path:new Path2D(d)}]));
  const current=new Map();
  function read(a){
    if(!a||a.attention||a.need||a.inferred||a.typing_until>Date.now()/1000||
       !['idle','working'].includes(a.displayStatus||a.status))return null;
    return current.get(a.id);
  }
  function mark(node,a){
    if(!node)return;
    const info=read(a),old=node.querySelector('.breakTag');
    if(old?.dataset.phase===info?.key)return;
    old?.remove();
    if(!info)return;
    const badge=document.createElement('strong');
    badge.className='breakTag';
    badge.dataset.phase=info.key;
    badge.style.color=info.color;
    badge.title='Animated break · '+info.label+' · Work status: '+publicState(a);
    badge.setAttribute('aria-label',badge.title);
    badge.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="'+info.d+'"/></svg>'+info.label;
    node.prepend(badge);
  }
  function rows(){
    for(const row of document.querySelectorAll('#active .agentRow')){
      mark(row.querySelector('.rowState'),agent(row.dataset.id));
    }
  }
  function hero(){mark(document.querySelector('#hero .state'),agent(selected))}
  function sync(stars){
    let changed=false;
    const live=new Set();
    for(const s of stars){
      if(!s.visible||s.gesture)continue;
      const phase=window.StarVisits?.phase?.(s)||window.Exploration?.phase(s);
      if(!phase)continue;
      live.add(s.id);
      const info=icons.get(phase);
      if(info!==current.get(s.id)){current.set(s.id,info);changed=true}
    }
    for(const id of current.keys())if(!live.has(id)){current.delete(id);changed=true}
    if(changed){rows();hero()}
  }
  return {read,sync,rows,hero};
})();
