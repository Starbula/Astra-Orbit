'use strict';
let folded=false,immersive=false;
// Use short, public activity reports. No private messages or model telemetry.
const phaseColors={working:'#68f1c6',testing:'#72ccff',building:'#ffb666',reviewing:'#c8a1ff',
 editing:'#73efac',researching:'#78e7fa',planning:'#ffabdc',typing:'#90f5dc',blocked:'#ff9b73',
 interrupted:'#cfafd1',waiting:'#ffce54',paused:'#cfb0ff',idle:'#94c4e9',disconnected:'#88879f',
 failed:'#ff858c',completed:'#bd9fff',preview:'#d69dff'};
function phaseOf(a){
 const current=a.displayStatus||a.status;
 if(ended(a))return current;
 if(a.attention)return 'waiting';
 if(a.typing_reply&&a.typing_until>Date.now()/1000)return 'typing';
 if(current!=='working')return current;
 const text=(a.activity||a.public_summary||'').trim().toLowerCase();
 if(/^(test(?:ing)?|checking|verifying|validating|running (?:the )?(?:tests?|checks?)|measuring)\b/.test(text))return 'testing';
 if(/^(build(?:ing)?|packaging|compiling|bundling|exporting)\b/.test(text))return 'building';
 if(/^(reviewing|comparing|reading|inspecting|auditing)\b/.test(text))return 'reviewing';
 if(/^(writing|editing|implementing|updating|adding|fixing|designing|connecting|revising|expanding)\b/.test(text))return 'editing';
 if(/^(researching|investigating|exploring|tracing|diagnosing)\b/.test(text))return 'researching';
 if(/^(planning|organising|organizing|outlining)\b/.test(text))return 'planning';
 return current;
}
const publicState=a=>a.attention&&!ended(a)?'Needs input':cap(phaseOf(a));
const phaseDot=a=>'<i class="dot" style="--dot:'+(phaseColors[phaseOf(a)]||'#68f1c6')+'"></i>';
function panels(){
 const frame=$('#frame'), hidden=folded||immersive;
 frame.classList.toggle('folded',hidden);
 frame.classList.toggle('immersive',immersive);
 $('#messages').inert=hidden;
 const side=$('#sideSwitch'),focus=$('#skySwitch');
 side.title=(hidden?'Show messages':'Hide messages')+' (Ctrl+B)';
 side.setAttribute('aria-expanded',String(!hidden));
 focus.title=immersive?'Show panels (Esc)':'Universe view (Ctrl+Shift+U)';
 focus.setAttribute('aria-pressed',String(immersive));
 focus.querySelector('span').textContent=immersive?'Show panels':'';
}
function foldMessages(){
 folded=immersive?false:!folded;immersive=false;panels();
}
function universeView(){
 Chat.stopVoice();
 TeamBoard.close();
 immersive=!immersive;
 $('#popup').hidden=true;
 panels();
}
let layoutKey='';
function layout(){
 if(!innerWidth || !innerHeight)return;
 const key=[innerWidth,innerHeight,prefs.scale,prefs.left,prefs.chatWidth,prefs.text,
   prefs.opacity,prefs.reduced,prefs.theme].join('|');
 if(layoutKey!==key){
   layoutKey=key;
   zoomUI=Math.max(.65,Math.min(innerWidth/1672,innerHeight/941,1.35)*prefs.scale);
   zoomUI=Math.min(zoomUI,innerWidth/1210,innerHeight/710);
   const w=innerWidth/zoomUI,h=innerHeight/zoomUI;
   const f=$('#frame');
   Object.assign(f.style,{zoom:zoomUI,width:w+'px',height:h+'px'});
   f.classList.toggle('tight',h<880);f.classList.toggle('narrow',w<1450);
   $('#right').classList.toggle('short',h<745||prefs.text>1.12&&h<830);
   const css=document.documentElement.style;
   f.classList.toggle('still',!!prefs.reduced);
   css.setProperty('--panel-opacity',Math.min(1,Math.max(.65,prefs.opacity??1)));
   css.fontSize=16*prefs.text+'px';
   css.setProperty('--left',Math.max(251,w*prefs.left/100)+'px');
   css.setProperty('--right',Math.max(436,w*prefs.chatWidth/100)+'px');
   css.setProperty('--reading-size',Math.max(15/zoomUI,16)*prefs.text+'px');
   css.setProperty('--accent',({Violet:'#d298ff',Rose:'#ffa2cd',Ocean:'#82ddff',Mint:'#82f5c1'})[prefs.theme]);
   css.setProperty('--base',({Violet:'#09081e',Rose:'#180a1d',Ocean:'#031324',Mint:'#03181d'})[prefs.theme]);
 }
 if(state)Cosmos.update(state.agents,selected,{...prefs,zoomUI},links());
}
function select(id,which='chat'){
 TeamBoard.close();
 if(id&&immersive)universeView();
 selected=id;tab=which;$('#popup').hidden=true;
 if(agent(id)&&ended(agent(id)))$('#past').hidden=false;
 // Merely opening a conversation must not interrupt a walk, visit or nap.
 // The actual selection already highlights its star in Cosmos.update().
 render();
}
function moodIcon(a){
 if(!a.showMood)return '';
 return '<svg class="moodMark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="'+StellarArt.moodMark(a.mood).d+'"/></svg>';
}
function rows(list,target,query,messages,hits){
 let wrap=$(target);
 let html=list.map(a=>{
 const match=hits.get(a.id),last=match||messages.get(a.id);
 const label=a.attention?'Needs input':publicState(a),mood=a.showMood?cap(a.mood):'';
 if(query&&!match&&![a.name,a.original,a.role,a.activity,a.task,a.id,label,mood].join(' ').toLocaleLowerCase().includes(query))return '';
 const writing=a.typing_reply&&a.typing_until>Date.now()/1000&&!ended(a);
 const status=writing?'Typing…':[label,mood].filter(Boolean).join(' · ');
 const title=a.task||a.activity||a.role;
 const summary=last?((last.sender==='@user'?'You · ':'')+(last.text||last.choice||last.attachments?.[0]?.name||last.action||'')):(a.activity||a.role);
 const recent=Math.max(a.seen||0,last?.time||0);
 const when=recent?new Date(recent*1000).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'';
 const tooltip=[a.name,status,title,summary,when?stamp(recent):''].filter(Boolean).join('\n');
 const pin=a.pinned?'<i class="pin" title="Pinned" aria-label="Pinned">◆</i>':'';
 const unread=a.unread?'<em class="unread">'+a.unread+'</em>':'';
 return '<button data-id="'+esc(a.id)+'" class="agentRow'+(selected===a.id?' selected':'')+(a.attention?' attention':'')+'" '+(match?'data-hit="yes" ':'')+'title="'+esc(tooltip)+'">'+portrait(a)+'<div><div class="rowName">'+pin+'<strong>'+esc(a.name)+'</strong>'+unread+'<time>'+esc(when)+'</time></div>'+
   '<div class="rowState">'+phaseDot(a)+'<span class="'+(writing?'typingNow':'')+'">'+esc(writing?status:label)+'</span>'+(!writing&&mood?moodIcon(a)+'<span>'+esc(mood)+'</span>':'')+'</div><span class="rowAssignment">'+esc(title)+'</span>'+
   (summary&&summary!==title&&last?'<span class="rowMessage">'+esc(summary)+'</span>':'')+'</div></button>';
 }).join('')||(!query&&target==='#past'&&state.boards?.some(b=>b.ended!=null)?'':'<p class="blank">'+(query?'No matches':target==='#active'?'No agents connected':'No past assignments yet')+'</p>');
 if(wrap.dataset.key!==html){
   wrap.dataset.key=html;wrap.innerHTML=html;
   if(target==='#active')BreakStatus.rows();
 }
}
function roster(){
 const query=$('#find').value.trim().toLocaleLowerCase();
 const messages=state.conversations.latest;
 const hits=state.conversations.search(query);
 const rank=a=>a.attention?3:a.pinned?2:a.unread?1:0;
 const history=state.agents.filter(ended).sort((a,b)=>rank(b)-rank(a)||b.seen-a.seen);
 rows(active().sort((a,b)=>rank(b)-rank(a)),'#active',query,messages,hits);
 rows(history,'#past',query,messages,hits);
 const pending=state.agents.reduce((sum,a)=>sum+(a.unread||0),state.unread||0);
 $('#sideSwitch').classList.toggle('pending',pending>0||active().some(a=>a.attention));
 $('#history').classList.toggle('open',!$('#past').hidden);
 $('#boardHistory').hidden=$('#past').hidden;
 $('#history small').textContent=(state.boards||[]).filter(b=>b.ended!=null||session()?.archived).length||history.length||'';
 $('#swarm').classList.toggle('selected',selected==='@swarm');
 $('#swarm span').innerHTML=state.unread?'<em class="unread">'+state.unread+'</em>':'';
 window.Distraction?.paint();
}
function showPanel(){
 const a=agent(selected),group=selected==='@swarm', panel=$('#right'),hero=$('#hero');
 if(!a&&!group||tab!=='chat')Chat.stopVoice();
 panel.hidden=!a&&!group;
 if(panel.hidden){$('#body').replaceChildren();hero.innerHTML='';hero.dataset.key='';return}
 panel.classList.toggle('details',tab!=='chat');
 panel.classList.toggle('noMood',!a?.showMood);
 panel.classList.toggle('group',group);
 const accent=a?.color||colours[a?.creature]||'#cd92ff';
 document.documentElement.style.setProperty('--tint',accent);
 let html=group?'<div class="groupHeads">'+active().slice(0,7).map(a=>portrait(a)).join('')+'</div><h2>Entire swarm</h2><p>'+active().length+' active · '+esc(session().name)+'</p>':
 portrait(a)+'<h2 class="ellipsis" title="'+esc(a.name)+'">'+esc(a.name)+'</h2><div class="role ellipsis">'+esc(a.role||'Role unavailable')+'</div><div class="state">'+phaseDot(a)+esc(publicState(a))+(a.showMood?'<b></b>'+moodIcon(a)+esc(cap(a.mood)):'')+'</div>'+
 (a.showMood?'<section class="mood" role="button" tabindex="0" title="Simulated mood · '+esc(a.moodSource)+' · Open full profile"><strong>'+esc(ended(a)?'Task outcome':a.moodSource==='Agent report'?'In '+a.name+'’s words':'What is happening')+'</strong><p>'+esc(a.reason)+'</p>'+(a.need?'<div><i>✦</i><span class="ellipsis">'+esc(a.need)+'</span></div>':'')+'</section>':'');
 if(hero.dataset.key!==html){hero.innerHTML=html;hero.dataset.key=html;BreakStatus.hero()}
 $$('[data-tab]').forEach(n=>n.classList.toggle('active',n.dataset.tab===tab));
 $('#chatSearch').style.visibility=tab==='chat'?'visible':'hidden';
 const body=$('#body');
 if(tab==='chat'){
 Chat.render(body,{snapshot:state,agent:a||null,preview,send,avatar,pickFile:()=>call('pick'),previewFile:path=>call('preview',{path}),toast,userName:prefs.display,
   profileIcon,profileKey:[prefs.avatar,bootInfo.pictureRevision]});
 if(visible&&!immersive&&!preview&&$('#shade').hidden&&document.hasFocus()&&(a?.unread||group&&state.unread)){
   const ids=state.conversations.unreadIds(a);
   if(ids.length)call('read',{session:state.session,id:selected,through:ids.at(-1),ids:ids.slice(0,400)});
 }
 }else if(tab==='profile')profile(body,a);
 else activity(body,a?.id);
}
function render(){
 if(!raw)return;
 const source=preview?demo:raw;
 const conversations=Conversations.forSnapshot(source);
 const counts=new Map();
 const agents=source.agents.map((a,i)=>interpret(a,source,conversations,counts,i));
 state={...source,agents,conversations,byAgent:new Map(agents.map(a=>[a.id,a])),
        unread:conversations.unreadIds(null).length};
 const count=active().length;
 Gestures.sync(count);activityMeter();
 $('#workspace span').textContent=bootInfo.paired&&!preview&&session()?.project==='Local workspace'?'ChatGPT Work':session()?.project||'Workspace';
 $('#workspace').title=session()?.name+' · Switch project or session';
 const conn=$('#connection');
 conn.classList.toggle('demo',preview);
 conn.innerHTML=preview?dot('preview')+'Visual preview':offline?dot('failed')+'Bridge unavailable':count?dot('working')+'Connected':session()?.archived?dot('disconnected')+'Archived':bootInfo.paired?(prefs.workReporting?dot('idle')+'Ready for Work':dot('waiting')+'Work paused'):dot('idle')+'Local only';
 conn.title=preview?'Return to live sessions':'Connect an agent or view the last check-in';
 $('#count').innerHTML=dot(count?'working':'disconnected')+count+' '+(preview?'in preview':'active');
 $('#empty').hidden=!!count||prefs.offlineBreaks&&state.agents.some(a=>a.status==='disconnected')||prefs.resting&&state.agents.some(a=>a.status==='completed');
 const latest=[...state.agents].sort((a,b)=>b.seen-a.seen)[0];
 const last=!count&&latest;
 $('#empty .moon').hidden=!!last;
 $('#resting').hidden=!last;
 if($('#resting').dataset.id!==(last?.id||'')){
   $('#resting').dataset.id=last?.id||'';$('#resting').innerHTML=last?portrait(last,150):'';
 }
 $('#recent').hidden=!last;
 $('#recent').onclick=()=>last&&select(last.id,'activity');
 $('#lastTime').textContent=last?publicState(last)+'   ·   '+stamp(last.seen):'';
 $('#lastTime').hidden=!last;
 $('#empty h2').textContent=session()?.archived?'Archived session':last?last.name+'  ·  '+(last.task||last.role):'A quiet universe';
 $('#empty p').textContent=last?last.activity||last.reason:session()?.archived?'Restore this session or select an open one to connect agents.':'Connect Codex to see its work here.';
 const current=active().sort((a,b)=>b.seen-a.seen)[0];
 $('#report').hidden=preview||!current||count>1||!!selected;
 if(!$('#report').hidden){
   const line=current.activity||current.task||current.role;
   $('#report').innerHTML='<small>'+phaseDot(current)+esc(publicState(current))+'  &nbsp;·&nbsp;  '+esc(stamp(current.seen))+'</small><span>'+esc(line)+'</span>';
   $('#report').onclick=()=>select(current.id,'activity');
   $('#report').title=line;
 }
 $('#empty [data-do=join]').hidden=session()?.archived;
 const user=$('#user');
 const userKey=JSON.stringify([prefs.display,prefs.avatar,bootInfo.pictureRevision||0]);
 if(user.dataset.identity!==userKey){
   const userName=document.createElement('span');userName.textContent=prefs.display;
   user.replaceChildren(profileIcon(),userName);
   user.dataset.identity=userKey;
 }
 roster();showPanel();window.Distraction?.sync(state,preview);layout();
 TeamBoard.refresh();
 if(!$('#feed').hidden)activity($('#feed'));
}
function togglePreview(){
 closeDialog();preview=!preview;
 if(preview){demo=previewData();selected='lyra'}else{demo=null;selected=null;prefs=displayPrefs(raw.settings);host.control(prefs.top?'top':'normal');refresh(true)}
 tab='chat';$('#feed').hidden=true;$('#find').value='';$('#past').hidden=true;Cosmos.reset();render();
}
function popup(x,y,items){
 const el=$('#popup');el.replaceChildren();
 for(let [name,fn,enabled=true] of items){
 const b=document.createElement('button');b.textContent=name;b.disabled=!enabled;
 b.onclick=()=>{el.hidden=true;fn()};el.append(b);
 }
 el.hidden=false;
 el.style.left=Math.max(5,Math.min((x+5)/zoomUI,innerWidth/zoomUI-el.offsetWidth-8))+'px';
 el.style.top=Math.max(5,Math.min((y+5)/zoomUI,innerHeight/zoomUI-el.offsetHeight-8))+'px';
}
function context(id,x,y,more=false){
 const a=agent(id);if(!a)return;
 if(!more&&!ended(a)&&!$('#sky').classList.contains('boardOpen')&&$('#universe').clientWidth){
   Gestures.open(id,()=>context(id,x,y,true));
   return;
 }
 popup(x,y,[['Message '+a.name,()=>select(id)],['Interact with '+a.name,()=>Gestures.open(id),!ended(a)],['View profile',()=>select(id,'profile')],['Follow',()=>Cosmos.follow(id),!ended(a)],['Centre here',()=>Cosmos.center(id),!ended(a)],[a.pinned?'Unpin':'Pin here',()=>Cosmos.pin(id,!a.pinned),!ended(a)],['Customise',()=>customise(a)],['Manage assignment',()=>manage(a),!preview]]);
}
function cameras(e){
 const astra=active().find(a=>a.creature==='astra');
 popup(e.clientX,e.clientY,[['Show entire universe',()=>Cosmos.reset()],['Centre on Astra',()=>Cosmos.center(astra.id),!!astra],['Arrange unpinned agents',()=>Cosmos.arrange()],['Stop following',()=>Cosmos.follow(null)],['Focus on a group',chooseGroup,active().length>0],['Swarm overview',()=>select('@swarm','profile')]]);
}
function start(){
 TeamBoard.mount();Gestures.mount();
 $('#bar').insertAdjacentHTML('afterbegin','<button id="sideSwitch" aria-controls="messages" aria-label="Toggle messages" aria-keyshortcuts="Control+b"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2.7" y="4" width="18.6" height="16" rx="2.5"/><path d="M9 4v16"/></svg></button>');
 $('#sky').insertAdjacentHTML('beforeend','<button id="skySwitch" aria-label="Toggle universe view" aria-keyshortcuts="Control+Shift+u"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="m10 3 2.3 6.7L19 12l-6.7 2.3L10 21l-2.3-6.7L1 12l6.7-2.3Z"/><path d="M19 2v6M16 5h6M20 16v5M17.5 18.5h5"/></svg><span></span></button>');
 $('#sideSwitch').onclick=foldMessages;
 $('#skySwitch').onclick=universeView;
 $('#find').placeholder='Search';
 $('#find').setAttribute('aria-label','Search agents and direct messages');
 panels();
 $$('[data-i]').forEach(n=>n.innerHTML=icon(n.dataset.i));
 Cosmos.mount($('#universe'),{select:id=>select(id),context,move:(id,x,y,pinned)=>personalise(id,{x,y,pinned})});
 for(const side of ['l','r','t','b','lt','rt','lb','rb']){
 const div=document.createElement('div');div.className='edge '+side;div.onpointerdown=()=>host.control('resize:'+side);$('#frame').append(div);
 }
 $('#bar').onpointerdown=e=>{if(e.button===0&&!e.target.closest('button'))host.control('drag')};
 $('#bar').ondblclick=e=>{if(!e.target.closest('button'))host.control('max')};
 $$('[data-ctl]').forEach(n=>n.onclick=()=>host.control(n.dataset.ctl));
 $$('[data-do]').forEach(n=>n.onclick=()=>({settings,compose,join,preview:togglePreview}[n.dataset.do])());
 $('#workspace').onclick=sessions;
 $('#connection').onclick=()=>preview?togglePreview():join();
 $('#swarm').onclick=()=>select('@swarm');
 $('#history').onclick=()=>{$('#past').hidden=!$('#past').hidden;roster();if(!$('#past').hidden)$('#history').scrollIntoView({block:'start'})};
 $('#find').oninput=()=>{if($('#find').value.trim())$('#past').hidden=false;roster()};
 $('.listArea').onclick=e=>{
   const row=e.target.closest('[data-id]'); if(!row)return;
   const query=row.dataset.hit&&$('#find').value.trim();
   select(row.dataset.id);
   if(query){
     const input=$('#body .ac-search input');
     if(input){Chat.search();input.value=query;input.dispatchEvent(new Event('input'));}
   }
 };
 $('.listArea').oncontextmenu=e=>{let row=e.target.closest('[data-id]');if(row){e.preventDefault();context(row.dataset.id,e.clientX,e.clientY)}};
 $('#closePanel').onclick=()=>select(null);
 $('#expandChat').onclick=()=>{
   const expanded=$('#frame').classList.toggle('wideChat');
   const btn=$('#expandChat');
   btn.title=expanded?'Return to split view':'Expand conversation';
   btn.setAttribute('aria-label',btn.title);btn.setAttribute('aria-pressed',String(expanded));
   layout();
 };
 $('#hero').onclick=e=>{if(e.target.closest('.mood'))select(selected,'profile')};
 $('#hero').onkeydown=e=>{if(e.key==='Enter')select(selected,'profile')};
 $$('[data-tab]').forEach(n=>n.onclick=()=>select(selected,n.dataset.tab));
 $('#chatSearch').onclick=()=>Chat.search();
 $('#count').onclick=cameras;
 $('#activityToggle').onclick=()=>{
 const f=$('#feed');f.hidden=!f.hidden;if(!f.hidden)activity(f);
 $('#activityToggle i:last-child').innerHTML=icon(f.hidden?'up':'down')
 };
 $$('[data-camera]').forEach(n=>n.onclick=()=>n.dataset.camera==='center'?Cosmos.reset():Cosmos.zoom(n.dataset.camera==='out'?1/1.22:1.22));
 $('[data-camera=center]').oncontextmenu=e=>{e.preventDefault();cameras(e)};
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#popup'))$('#popup').hidden=true});
 $('#shade').onclick=e=>{if(e.target===$('#shade'))closeDialog()};
 addEventListener('keydown',e=>{
 if(e.key==='Escape'){
 if(!$('#shade').hidden)closeDialog();else if(!$('#popup').hidden)$('#popup').hidden=true;else if(!$('#board').hidden)TeamBoard.close();else if(immersive)universeView();else if(!$('#feed').hidden)$('#activityToggle').click();else if(selected)select(null);
 }else if(!$('#shade').hidden||e.repeat)return;
 else if(e.ctrlKey&&e.shiftKey&&e.code==='KeyU'){e.preventDefault();universeView()}
 else if(e.ctrlKey&&e.shiftKey&&e.code==='KeyM'){e.preventDefault();$('#boardToggle').click()}
 else if(e.ctrlKey&&e.key==='f'&&!$('#board').hidden){e.preventDefault();$($('#boardFolders').hidden?'#boardSearch':'#folderSearch').focus()}
 else if(e.ctrlKey&&e.code==='KeyB'&&!e.target.closest('input,textarea,[contenteditable]')){e.preventDefault();foldMessages()}
 else if(e.ctrlKey&&e.key==='f'){e.preventDefault();if(immersive)universeView();if(selected&&tab==='chat')Chat.search();else{if(folded)foldMessages();$('#find').focus()}}
 else if(e.ctrlKey&&e.key===','){e.preventDefault();settings()}
 });
 addEventListener('resize',layout);
 addEventListener('focus',()=>{if(state&&$('#shade').hidden)showPanel()});
 host.visibility.connect(v=>{visible=v;Cosmos.suspend(!v);if(v)refresh(true)});
 layout();
}
new QWebChannel(qt.webChannelTransport,async channel=>{
 host=channel.objects.native;
 host.voice.connect(Chat.voice);
 host.finished.connect((id,text)=>{
 const [resolve,reject]=pending.get(id)||[];pending.delete(id);const r=JSON.parse(text);
 if(r.error)reject?.(Error(r.error));else resolve?.(r.result)
 });
 bootInfo=await call('boot');
 $('.versionLabel').textContent='Orbit '+bootInfo.version;
 start();await refresh(true);
 if(prefs.top)host.control('top');
 if(bootInfo.preview&&raw)togglePreview();
 host.ready();setInterval(()=>{refresh();activityMeter()},950);
});

function activityMeter(now=Date.now()/1000){
 if(!state)return;
 const host=$('#activityToggle'),meter=host.querySelector('[data-i="bars"]');
 const times=state.agents.filter(a=>a.status==='working'&&!a.inferred).flatMap(a=>a.workTimes||[])
   .filter(t=>now>=t&&now-t<65);
 const weight=times.reduce((sum,t)=>sum+Math.min(1,(65-(now-t))/50),0);
 const bars=Math.min(4,Math.ceil(weight-1e-6));
 const hint='Activity · '+times.length+' distinct work '+(times.length===1?'report':'reports')+' in the last 65 seconds · '+bars+' of 4 bars';
 if(host.title!==hint){host.title=hint;host.setAttribute('aria-label',hint)}
 if(meter.dataset.level===String(bars))return;
 meter.dataset.level=String(bars);
 meter.innerHTML='<svg aria-hidden="true" viewBox="0 0 25 24" width="25" height="24">'+[0,1,2,3].map(i=>
  '<rect rx="1.8" x="'+(1+6*i)+'" y="'+(16-i*4)+'" width="3.6" height="'+(5+4*i)+'" fill="'+(i<bars?['#7ce8cc','#9aebc5','#ffd385','#ffac74'][i]:'#817799')+'" opacity="'+(i<bars?1:.53)+'"/>').join('')+'</svg>';
}
