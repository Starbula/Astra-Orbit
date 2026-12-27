'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const esc=v=>String(v??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const cap=v=>v?v[0].toUpperCase()+v.slice(1):'';
const stamp=v=>new Date(v*1000).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const paths={
 settings:'M9.5 2h5l.6 2.7 2 .9 2.5-1.3 2.4 4.1-2.2 1.9v3.3l2.2 1.9-2.4 4.1-2.5-1.3-2 .9-.6 2.8h-5l-.6-2.8-2-.9-2.5 1.3L2 15.5l2.2-1.9v-3.3L2 8.4l2.4-4.1 2.5 1.3 2-.9z M15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0',
 minus:'M5 12H19',plus:'M4 12H20 M12 4V20',square:'M5 5H19V19H5Z',x:'M5 5L19 19 M19 5L5 19',
 down:'M5 9l7 7 7-7',up:'M5 15l7-7 7 7',search:'M17 10.5A6.5 6.5 0 1 1 4 10.5 6.5 6.5 0 0 1 17 10.5 M15.5 15.5L21 21',
 people:'M1 19Q1 13 8.7 13Q16.3 13 16.3 19 M12.5 8a3.8 3.8 0 1 1-7.6 0 3.8 3.8 0 1 1 7.6 0 M16.5 6a3 3 0 0 1 0 6M17 13.5Q22.5 13.5 23 18',
 history:'M3 4V9H8M3 9A10 10 0 1 1 3 16M12 6v6l3 2',
 target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M1 12H4M20 12H23 M12 1v3M12 20v3M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 full:'M3 8V3H8M16 3H21V8M21 16V21H16M8 21H3V16',
 smile:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M8.5 9v1M15.5 9v1 M8 14q4 6 8 0',
 bars:'M5 18v-4 M11 18V10 M17 18V5'
};
const icon=(key,size=({down:21,up:20,bars:24,plus:27,settings:27,people:28,search:23,smile:28}[key]||24))=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="'+(key==='bars'?'#ffde78':'currentColor')+'" stroke-width="'+(key==='bars'?2.4:1.65)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
const colours={astra:'#c097ff',lyra:'#ffa3d4',orion:'#75acff',sage:'#90efc8',sol:'#ffca78',echo:'#7deafc'};
const styles={astra:'Thoughtful, organised and gently curious',lyra:'Creative, expressive and imaginative',orion:'Analytical, inventive and determined',sage:'Patient, observant and reflective',sol:'Optimistic, energetic and proactive',echo:'Attentive, playful and inquisitive'};
const moods=Object.keys(StellarArt.poses);
const defaults={display:'You',avatar:'Moon',theme:'Violet',brightness:1,nebula:1,stars:1,particles:1,size:1,speed:1,intensity:1,flybys:true,offlineBreaks:false,explore:true,visits:true,links:true,selection:true,expressions:true,personality:true,moods:true,sound:false,notifications:true,text:1,scale:1,left:15,right:26.8,quality:'high',fps:60,reduced:false,top:false,retention:0,resting:false};
defaults.walkFrequency='occasional';
defaults.soloPlay=true;
defaults.softwareRendering=false;
defaults.workReporting=true;
Object.assign(defaults,{bubbles:true,bubbleInterval:25,opacity:.96,reportedOnly:true,chatWidth:28,rapportEnabled:true});
let prefs={...defaults},raw=null,state=null,selected=null,tab='chat',preview=false,zoomUI=1,host,seq=0,pending=new Map(),visible=true,demo=null,timer,bootInfo,offline=false;
const ended=a=>['failed','disconnected','completed'].includes(a.status);
const agent=id=>state?.byAgent.get(id);
const active=()=>state.agents.filter(a=>!ended(a));
const session=()=>state.sessions.find(x=>x.id===state.session);
const portrait=(a,size)=>'<canvas data-avatar="'+esc(a.id)+'" '+(size?'style="width:'+size+'px;height:'+size+'px"':'')+'></canvas>';
const dot=status=>'<i class="dot" style="--dot:'+({blocked:'#ff9b73',interrupted:'#cfafd1',waiting:'#ffce54',paused:'#cfb0ff',idle:'#94c4e9',disconnected:'#88879f',failed:'#ff858c',completed:'#bd9fff',preview:'#d69dff'}[status]||'#68f1c6')+'"></i>';
const avatar=portrait;
function call(op,p={}){
 return new Promise((resolve,reject)=>{pending.set(++seq,[resolve,reject]);host.request(seq,op,JSON.stringify(p))});
}
function toast(message){const n=$('#toast');n.hidden=false;n.textContent=message;clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,3800)}
window.addEventListener('unhandledrejection',ev=>{toast(ev.reason?.message||String(ev.reason));console.error(String(ev.reason))});
function previewData(){
 const info=[
 ['astra','Coordinator','Coordinating the team','happy','The team has a shared direction.'],
 ['lyra','Visual designer','The colours are ready!','excited','The new palette works beautifully against the night sky.','A colour choice would help me finish.'],
 ['orion','Timeline developer','Building the timeline','happy','The timing plan is clear.'],
 ['sage','Layout reviewer','Reviewing layouts','content','The layout has room to breathe.'],
 ['sol','Lighting designer','Needs your input','happy','The two lighting options are ready.','Choose a lighting direction.'],
 ['echo','Transition tester','Testing transitions','happy','The transition sequence is ready to check.']];
 const now=Date.now()/1000;
 return {session:'preview',sessions:[{name:'Visual preview',project:'Orbit Studio',id:'preview'}],
  agents:info.map(([id,role,activity,mood,reason,need])=>({id,name:cap(id),role,activity,mood,reason,need,creature:id,parent:id==='astra'?null:'astra',status:id==='sol'?'waiting':'working',attention:id==='sol',custom:{},source:'Visual preview'})),events:[],
  messages:[{id:1,sender:'@user',targets:['lyra'],group:false,time:now-300,text:'How’s it going, Lyra?',acked:[]},
  {id:2,sender:'lyra',targets:['@user'],group:false,time:now-180,text:'I’ve narrowed it down to two.\nWhich glow do you prefer?',acked:[],choices:[{label:'Rose',color:'#ff86bd'},{label:'Violet',color:'#ab83ff'}]}]};
}
function workReports(a,snap,now=Date.now()/1000){
 if(a.status!=='working'||a.inferred||!a.started)return [];
 const seen=new Set(),times=[];
 for(let i=snap.events.length-1;i>=0&&times.length<8;i--){
   const e=snap.events[i];
   if(e.agent!==a.id||e.time<a.started||e.time>now||now-e.time>=65)continue;
   if(!/^(activity|progress|milestone|review|investigation|research|discovery|retry|resolved|debugging|test(?:s)?(?:[ _-](?:passed|failed))?|build(?:[ _-](?:success|passed|failed))?|validation|implementation|fix|verified|analysis|testing)$/i.test(e.type))continue;
   const key=String(e.text||'').toLowerCase().trim();
   if(!key||seen.has(key))continue;
   seen.add(key);times.push(e.time);
 }
 return times;
}
function interpret(a, snapshot, conversations, counts, i){
 const custom=a.custom||{}, kind=custom.creature||a.creature;
 const reading=WorkSignals.expression(a,snapshot,preview);
 const mood=prefs.moods?reading.mood:'neutral';
 const reason=reading.reason;
 const buddy=counts.get(kind)||0;
 if(!ended(a))counts.set(kind,buddy+1);
 const alias=custom.name||a.name;
 const shifted=buddy?'#'+[0xd390ff,0xffa182,0x80eaea,0x95c2ff,0xff99c6,0xdfea89,0xabb1ff][(i+buddy)%7].toString(16):'';
 return {...a,workTimes:workReports(a,snapshot),
  unread:conversations.unread(a.id),newGroup:conversations.newGroup(a.id),
  name:alias,original:a.name,creature:kind,mood,reason,moodSource:reading.source,showMood:prefs.moods&&reading.source!=='Unreported',displayStatus:a.displayStatus||a.status,
  color:/^#[0-9a-f]{6}$/i.test(custom.color)?custom.color:shifted,
  energy:custom.energy||(buddy?['halo','rings','comet','embers'][(i+buddy)%4]:'natural'),
  face:custom.face||(buddy?'sparkle':'classic'),x:custom.x??undefined,y:custom.y??undefined,pinned:!!custom.pinned,
  style:prefs.personality?(custom.personality||a.personality||styles[kind]):'Disabled'};
}
function links(){
 const workers=new Map(active().map(a=>[a.id,a])), edges=new Map(),now=Date.now();
 const boards=new Map((state.boards||[]).map(b=>[b.id,b]));
 const budget=Math.max(12,Math.ceil(workers.size*1.4));
 function edge(from,to,time=0,kind='',boardId){
   const a=workers.get(from),b=workers.get(to);
   if(!a||!b||a===b||a.board!==b.board||boardId!=null&&boardId!==a.board)return;
   const board=boards.get(a.board);
   if(boards.size&&(!board||board.ended!=null))return;
   const lifetime=kind==='sibling'?45000:18000;
   if(kind&&(!Number.isFinite(time)||time<=0||time>now||now-time>=lifetime||
      time<Math.max(a.started||0,b.started||0,board?.started||0)*1000))return;
   const key=JSON.stringify([from,to].sort());
   if(!edges.has(key)){
     if(edges.size>=budget)return;
     edges.set(key,{from,to,signals:[],time:0,sibling:kind==='sibling',expires:kind?time+lifetime:0});
   }
   const link=edges.get(key);
   if(!kind){link.expires=0;return}
   if(kind==='sibling')return;
   if(link.expires)link.expires=Math.max(link.expires,time+lifetime);
   if(link.signals.length<24&&!link.signals.some(s=>s.time===time&&s.from===from&&s.kind===kind))
     link.signals.push({time,from,kind});
   if(kind==='message'&&time>link.time)Object.assign(link,{time,from,to});
 }
 for(const a of workers.values())if(a.parent)edge(a.parent,a.id);
 if(!preview){
   // The collaboration receipt mirrors a real post. Only the post supplies
   // the direction and time of a message packet.
   for(const m of state.messages.slice(-160).reverse()){
     if(!workers.has(m.sender)||now-m.time*1000>=18000)continue;
     for(const id of m.targets)edge(m.sender,id,m.time*1000,'message',m.board);
   }
   const moved=new Set();
   for(let i=state.events.length-1;i>=0;i--){
     const e=state.events[i];
     const worker=workers.get(e.agent);
     if(!worker||e.session!=null&&e.session!==state.session)continue;
     if(/^(registered|reconnected|parent|assignment)$/.test(e.type)){moved.add(e.agent);continue}
     if(moved.has(e.agent)||now-e.time*1000>=18000)continue;
     if(/^(praise|correction|handoff)$/.test(e.type)){
       const target=workers.get(e.details),board=boards.get(worker.board);
       if(e.source!=='agent'||!target||moved.has(target.id)||!e.text?.trim())continue;
       if(e.type!=='handoff'&&(board?.root!==worker.id||target.parent!==worker.id))continue;
       edge(worker.id,target.id,e.time*1000,'update',e.board);
     }else if(worker.parent&&!/^(ack|message|decision|request|collaboration|heartbeat|typing|expression|work_bubble)$/.test(e.type)){
       edge(worker.id,worker.parent,e.time*1000,'update',e.board);
     }
   }
 }
 for(const a of workers.values())for(const id of a.collaborators||[])edge(a.id,id);
 if(!preview){
   // A chain rather than a complete graph keeps a large team readable. An
   // affiliation carries no packet, no chat timestamp and no wake signal.
   const previous=new Map();
   for(const a of workers.values()){
     if(!a.board||!a.parent||workers.get(a.parent)?.board!==a.board||a.status!=='working')continue;
     const time=(a.workTimes?.[0]||0)*1000;
     if(!Number.isFinite(time)||time>now||now-time>=45000||time<(a.started||0)*1000)continue;
     const prior=previous.get(a.parent);
     if(prior)edge(prior.id,a.id,Math.min(time,prior.time),'sibling');
     previous.set(a.parent,{id:a.id,time});
   }
 }
 return Array.from(edges.values());
}
async function change(op,data={}){
 if(preview)throw Error('Visual preview is separate from live sessions.');
 const result=await call(op,{session:state.session,...data});
 await refresh(true);
 return result;
}
async function personalise(id,custom){
 if(preview){Object.assign(demo.agents.find(a=>a.id===id).custom,custom);render();return}
 return change('customize',{id,custom});
}
async function send(data){
 if(!preview)return change('send',data);
 if(data.session!=='preview')throw Error('This draft belongs to a different session.');
 demo.messages.push({...data,id:demo.messages.length+1,sender:'@user',time:Date.now()/1000,acked:[]});
 if(data.choice&&data.targets.includes('lyra')){
   demo.agents[1].custom.color=data.choice==='Violet'?'#be90ff':'#ff83c2';
   demo.agents[1].mood='accomplished';demo.agents[1].reason='You chose the '+data.choice.toLowerCase()+' glow in visual preview.';demo.agents[1].need='';
 }
 render();toast('Preview only · Nothing was sent to an agent.');
}
function displayPrefs(settings){
 const result={...defaults,...settings};
 if(!settings?.widths14){
   if(result.left===19.1)result.left=defaults.left;
   if(result.chatWidth===39)result.chatWidth=defaults.chatWidth;
 }
 return result;
}
