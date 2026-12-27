'use strict';
function closeDialog(){$('#shade').hidden=true;$('#dialog').replaceChildren()}
function button(label,fn,cls='secondary',enabled=true){
 const b=document.createElement('button');b.textContent=label;b.className=cls;b.disabled=!enabled;
 b.onclick=async()=>{b.disabled=true;try{await fn(b)}catch(e){toast(e.message)}finally{b.disabled=false}};return b;
}
function modal(title,html='',actions=[]){
 Chat.stopVoice();
 const dialog=$('#dialog');$('#shade').hidden=false;
 dialog.innerHTML='<header><h2 id="dialogTitle">'+esc(title)+'</h2><button aria-label="Close dialog">'+icon('x')+'</button></header><div class="scroll">'+html+'</div>';
 $('#dialog header button').onclick=closeDialog;
 if(actions.length){
 const footer=document.createElement('footer');for(let spec of actions)footer.append(button(...spec));dialog.append(footer);
 }
 return $('#dialog .scroll');
}
function confirmAction(name,message,go){
 modal(name,'<p>'+esc(message)+'</p>',[['Cancel',closeDialog],[name,async()=>{await go();closeDialog()},'danger']]);
}
async function join(){
 if(preview){togglePreview();return}
 const last=[...state.agents].sort((a,b)=>b.seen-a.seen)[0];
 const archived=session().archived;
 const msg=archived?'Restore this session or select an open one before connecting.':'Choose <strong>Manual connection</strong> to get a prompt for this session. Paste it into a local Codex chat along with your task.';
 const info='<div class="workInfo"><strong>'+dot(archived?'disconnected':active().length?'working':'idle')+(archived?'Archived session':bootInfo.paired?'Local Work session':'Local session')+'</strong><p>'+msg+'</p></div>'+
 '<p>'+active().length+' active · '+esc(session().name)+'</p><p>'+(last?'Last contact from '+esc(last.name)+' · '+stamp(last.seen):'No check-ins yet.')+'</p>'+
 '<h3>How activity appears</h3><p>Only agents that check in appear here. Messages wait for the next inbox check. After three minutes without contact, Astra moves the agent to History.</p>'+
 '<h3>Local data folder</h3><p>'+esc(bootInfo.root)+'</p>';
 modal('Connect an agent',info,[['Visual preview',togglePreview],['Manual connection',manualJoin,'primary',!archived]]);
}
async function manualJoin(){
 const sid=state.session;
 const {text}=await call('join',{session:sid});
 const box=modal('Connect a participating agent','<p>Choose <strong>Copy prompt</strong> and paste it into Codex with your task. Codex needs permission to run local commands and write to the Astra data folder.</p><p><strong>'+active().length+' connected</strong> · '+esc(session().project+' / '+session().name)+'</p><p>Agents check their inbox while working. A queued message cannot wake an inactive agent. After three minutes without contact, Astra marks the agent disconnected.</p><pre class="prompt">'+esc(text)+'</pre>',[
 ['Visual preview',togglePreview],['Copy prompt',()=>{host.copy(text);toast('Connection prompt copied')},'primary']]);
 box.querySelector('pre').title='Includes the current folder and session ID';
}
function sessions(){
 if(preview){modal('Visual preview','<p>The six creatures and example conversation are for visual testing. Messages and appearance edits here are temporary. Live sessions stay separate.</p>',[['Stay in preview',closeDialog],['Return to live',togglePreview,'primary']]);return}
 const box=modal('Projects and sessions','<p>Switch sessions or start a new one. Each session has its own inboxes, history and activity.</p>',[['Connect an agent',join],['New session',newSession,'primary']]);
 for(const s of state.sessions){
 const div=document.createElement('div');div.className='sessionRow'+(s.id===state.session?' current':'');
 const switcher=button('',async()=>{await change('switch',{session:s.id});closeDialog()},'');
 switcher.innerHTML='<strong>'+esc(s.project)+'</strong><small>'+esc(s.name)+(s.archived?' · Archived':'')+(s.id===state.session?' · Current':'')+'</small>';
 div.append(switcher,button(s.archived?'Restore':'Archive',()=>{
 if(!s.archived)confirmAction('Archive session','Archive '+s.name+'? It will be read-only until restored. Your retention setting applies.',()=>change('archive',{session:s.id,archived:true}));
 else change('archive',{session:s.id,archived:false}).then(sessions);
 },'smallBtn'));box.append(div);
 }
}
function newSession(){
 modal('New session','<label class="formRow">Project <input id="projectName" list="projects" maxlength="100" value="'+esc(session().project)+'"></label><datalist id="projects">'+[...new Set(state.sessions.map(s=>s.project))].map(p=>'<option value="'+esc(p)+'"></option>').join('')+'</datalist><label class="formRow">Session <input id="sessionName" placeholder="Give this session a name" maxlength="100"></label><label class="formRow">Concurrency limit <input type="number" min="1" id="slots" placeholder="Only if known"></label><p>This is a reported limit for the overview. It cannot change the host’s concurrency.</p>',[['Back',sessions],['Create session',async()=>{
 const slots=Number($('#slots').value)||null;await change('create',{project:$('#projectName').value.trim(),name:$('#sessionName').value.trim(),slots});closeDialog();
 },'primary']]);$('#sessionName').focus();
}
function compose(){
 const box=modal('New conversation','<p>Choose a participating agent or send a group message.</p>',[[preview?'Back to live':'Connect an agent',join],['Entire swarm',()=>{closeDialog();select('@swarm');Chat.focus()},'primary']]);
 for(let a of active()){
 const b=button('',()=>{closeDialog();select(a.id);Chat.focus()},'agentRow');
 b.innerHTML=portrait(a)+'<div><strong>'+esc(a.name)+'</strong><span>'+esc(a.role)+'</span></div>'+dot(a.status);box.append(b);
 }
}
function chooseGroup(){
 const list=active();
 modal('Choose agents',list.map((a,i)=>'<label class="formRow">'+esc(a.name)+'<input class="groupChoice" type="checkbox" value="'+i+'" checked></label>').join(''),[['Focus camera',()=>act(false)],['Collaborate in chat',()=>act(true),'primary']]);
 function act(chat){let ids=$$('.groupChoice:checked').map(el=>list[el.value].id);if(!ids.length)return toast('Select at least one agent.');closeDialog();if(chat){select('@swarm');Chat.target(ids)}else Cosmos.focus(ids)}
}
function fields(box,config,initial){
 let controls={};
 for(let item of config){
  if(typeof item==='string'){const h=document.createElement('h3');h.textContent=item;box.append(h);continue}
  const [key,caption,type,min,max,step]=item;
  const label=document.createElement('label');label.className='formRow';label.textContent=caption;
  const input=document.createElement(Array.isArray(type)?'select':'input');
  if(Array.isArray(type))type.forEach(t=>input.add(new Option(key==='bubbleInterval'?t+' seconds':cap(String(t)),t)));
  else input.type=type;
  if(type==='checkbox')input.checked=!!initial[key];
  else if(type==='range'){
    Object.assign(input,{min,max,step,value:initial[key]});
    const o=document.createElement('output');
    input.oninput=()=>{o.value=String(Number((+input.value*(max<=3?100:1)).toFixed(1)))+'%'};input.oninput();label.append(o);
  }else input.value=initial[key]??'';
  if(type==='text')input.maxLength=key==='personality'?200:60;
  input.dataset.field=key;
  label.append(input);box.append(label);controls[key]=input;
 }
 return ()=>Object.fromEntries(Object.entries(controls).map(([k,i])=>[k,i.type==='checkbox'?i.checked:i.type==='range'||typeof initial[k]==='number'?Number(i.value):i.value.trim()]));
}
function profileIcon(kind=prefs.avatar,display=prefs.display,picture=bootInfo?.picture){
 const node=document.createElement('i');
 node.className='profileIcon';node.setAttribute('aria-hidden','true');
 if(kind==='Picture'&&typeof picture==='string'&&picture.startsWith('data:image/png;base64,')){
   const img=new Image();img.alt='';
   img.onerror=()=>node.replaceChildren(profileIcon('Moon'));
   img.src=picture;node.append(img);
 }else if(['Star','Sun','Initial'].includes(kind)){
   node.textContent=kind==='Initial'?Array.from(display||'?')[0]:kind==='Star'?'★':'☀';
 }else node.classList.add('moon');
 return node;
}
function settings(reset=false){
 let picture=reset===true?'':bootInfo.picture;
 const save=async()=>{
 const s=collect();if(!s.display)throw Error('Enter a display name.');
 const apply=async()=>{
   const restart=!preview&&s.softwareRendering!==!!prefs.softwareRendering;
   s.widths14=true;
   if(!preview){
     const next=s.avatar==='Picture'?picture:'';
     const applyPicture=next!==bootInfo.picture;
     await change('settings',{settings:s,applyPicture});
     if(applyPicture){
       bootInfo.picture=next;
       bootInfo.pictureRevision=(bootInfo.pictureRevision||0)+1;
       render();
     }
   }else{prefs=s;render()}
   host.control(s.top?'top':'normal');closeDialog();
   if(restart)toast('Restart Astra to apply the rendering change.');
 };
 if(s.retention&&(!prefs.retention||s.retention<prefs.retention))confirmAction('Apply retention','Archived sessions older than '+s.retention+' days will be permanently removed. Continue?',apply);
 else await apply();
 };
 const credit='<p class="creatorCredit">Astra Orbit '+esc(bootInfo.version)+' · Created by <strong>Starbula</strong></p>';
 const notice=preview?'<p>Preview changes last until you return to live mode.</p>':'';
 const box=modal('Settings',credit+notice,[['Reset defaults',()=>settings(true)],['Cancel',closeDialog],['Apply',save,'primary']]);
 const gallery=document.createElement('details');gallery.className='expressionList';
 gallery.innerHTML='<summary>Preview all '+moods.length+' expressions</summary><div></div>';
 gallery.ontoggle=()=>{
   const grid=gallery.querySelector('div');
   if(!gallery.open||grid.children.length)return;
   for(const mood of [...moods].sort()){
     const cell=document.createElement('div'),can=document.createElement('canvas');
     can.width=176;can.height=152;
     const s=StellarArt.create({id:mood,creature:'astra',mood,energy:'quiet'},0);
     StellarArt.tick(s,0,0,{reduced:true,intensity:0,expressions:true,speed:0},0,0);
     StellarArt.render(can.getContext('2d'),s,88,76,59,{zoomUI:1,quality:'high',particles:0,intensity:0,reduced:true},true);
     cell.append(can,cap(mood));grid.append(cell);
   }
 };
 box.append(gallery);
 const tones=document.createElement('details');tones.className='toneExamples';
 tones.innerHTML='<summary>Compare the six rapport levels</summary><p>These sample replies show how a worker might sound. The same quality of help applies at every level.</p>';
 for(const t of bootInfo.toneExamples||[]){
   const row=document.createElement('p'),label=document.createElement('b');
   label.textContent=t.label;row.append(label,t.example);tones.append(row);
 }
 box.append(tones);
 if(!preview){
   const test=document.createElement('div');test.className='checkVoice';
   const hint=document.createElement('p');hint.setAttribute('role','status');
   hint.textContent='Test local English speech with a sample phrase. Your microphone stays off.';
   test.append(button('Check dictation',async()=>{
     hint.textContent='Checking speech recognition on this PC…';
     hint.textContent=await call('check_voice');
   },'smallBtn'),hint);box.append(test);
 }
 const collect=fields(box,[
 'Personal',['display','Display name','text'],['avatar','Profile avatar',['Moon','Star','Sun','Initial',...(picture?['Picture']:[])]],['theme','Colour theme',['Violet','Rose','Ocean','Mint']],
 'Universe',['brightness','Brightness','range',0,2,.05],['nebula','Nebula intensity','range',0,2,.05],['stars','Twinkling star density','range',0,2,.05],['particles','Particle density','range',0,2,.05],['size','Creature size','range',.6,1.5,.05],['speed','Movement speed','range',0,2,.05],['intensity','Animation intensity','range',0,2,.05],['flybys','Occasional space visitors','checkbox'],['explore','Quiet walks and naps','checkbox'],['walkFrequency','Wandering frequency',['rare','occasional','frequent']],['soloPlay','Play with toys, magic and nature on breaks','checkbox'],['visits','Binary chats during breaks','checkbox'],['offlineBreaks','Show disconnected stars on a break','checkbox'],['links','Show connections','checkbox'],['selection','Selection rings','checkbox'],['resting','Keep completed stars resting','checkbox'],
 'Expression and communication',['expressions','Animate expressions','checkbox'],['personality','Show personality styles','checkbox'],['moods','Show simulated moods','checkbox'],['reportedOnly','Reported moods only','checkbox'],['notifications','Flash taskbar for new messages','checkbox'],['sound','Play a system sound','checkbox'],
 ['bubbles','Show work bubbles','checkbox'],['bubbleInterval','Time between bubbles',[15,25,45,60]],
 'Display and performance',['text','Text size','range',.85,1.2,.05],['scale','Interface scale','range',.8,1.2,.05],['left','Sidebar width (%)','range',13,24,.1],['chatWidth','Chat width (%)','range',24,54,1],['quality','Rendering quality',['high','medium','low']],['fps','Frame rate limit',[15,24,30,45,60,90,120]],['reduced','Reduced motion','checkbox'],['top','Always on top','checkbox'],
 ...(!preview?[['softwareRendering','Software rendering for flicker (restart Astra)','checkbox']]:[]),
 ['opacity','Panel opacity','range',.65,1,.05],
 'Storage',['workReporting','Allow automatic check-ins (work and pulse)','checkbox'],['rapportEnabled','Remember rapport across sessions','checkbox'],['retention','Archive retention in days',[0,7,30,90,180,365]]
 ],reset===true?defaults:prefs);
 const walks=box.querySelector('[data-field=explore]');
 const frequency=box.querySelector('[data-field=walkFrequency]');
 const solo=box.querySelector('[data-field=soloPlay]');
 const updateFrequency=()=>{frequency.disabled=solo.disabled=!walks.checked};
 walks.addEventListener('change',updateFrequency);
 updateFrequency();
 const preset=box.querySelector('[data-field=avatar]'),name=box.querySelector('[data-field=display]');
 if(!preset.value)preset.value='Moon';
 const row=document.createElement('div'),swatch=document.createElement('div');
 row.className='picturePicker';swatch.className='pictureSwatch';
 const update=()=>{
   swatch.replaceChildren(profileIcon(preset.value,name.value,picture));
   remove.hidden=!picture;
 };
 const choose=button('Choose picture',async()=>{
   const picked=await call('pick_picture');
   if(!picked||!box.isConnected)return;
   picture=picked;
   if(!preset.querySelector('[value=Picture]'))preset.add(new Option('Picture','Picture'));
   preset.value='Picture';update();
 },'smallBtn');
 choose.id='choosePicture';
 const remove=button('Remove',()=>{
   picture='';preset.querySelector('[value=Picture]')?.remove();
   preset.value='Moon';update();
 },'smallBtn');
 remove.id='removePicture';
 const hint=document.createElement('small');
 hint.textContent='Centre crop · Saved locally when you apply';
 row.append(swatch,choose,remove,hint);
 if(!preview)preset.parentElement.after(row);
 preset.onchange=update;name.oninput=update;update();
 box.insertAdjacentHTML('beforeend','<p>Zero keeps history indefinitely. Retention applies only to archived sessions. Conversations are stored locally in the data folder.</p>');
 box.insertAdjacentHTML('beforeend','<h3>Shortcuts</h3><p>Ctrl+B toggles the sidebar. Ctrl+Shift+U toggles universe view. Esc returns to the panels. Use Ctrl+F to search, Ctrl+, for settings and F11 for fullscreen.</p>');
}
// The preview shows the character of each route. Actual paths adapt to free space.
const walkExamples={
 homebody:['Stays close to home and takes short, gentle walks.', 'M56 26 C53 9 80 14 71 27 S36 39 42 26 S58 18 56 26'],
 observer:['Takes short arcs and pauses to watch passing visitors.', 'M56 26 Q30 1 15 21 Q24 44 56 26 Q77 7 94 18 Q100 34 56 26'],
 explorer:['Roams further out in broad curves before coming home.', 'M56 26 C14 4 1 40 30 41 S112 38 98 17 S76 7 56 26'],
 playful:['Weaves around and may chase a passing visitor.', 'M56 26 C15 -16 -12 67 56 26 C124 -15 95 68 56 26'],
 patrol:['Follows a measured circuit and returns to the starting point.', 'M56 26 Q27 26 27 15 Q27 9 34 9 H81 Q89 9 89 17 V33 Q89 41 80 41 H37 Q27 41 27 33 Q27 26 56 26'],
 still:['Skips solo walks and chases. This star can still nap.', '']
};
function showWalkExample(box,a){
 const choice=box.querySelector('[data-field=walkStyle]');
 const personality=box.querySelector('[data-field=personality]');
 const hint=document.createElement('div');
 hint.className='walkHint';
 hint.setAttribute('aria-live','polite');
 choice.closest('label').after(hint);
 choice.options[0].textContent='Match personality';
 const update=()=>{
   const unchanged=personality.value===(a.custom?.personality||a.personality||styles[a.creature]);
   const custom={...a.custom,personality:unchanged?a.custom?.personality:personality.value,walkStyle:choice.value};
   const style=Exploration.walkStyle({...a,custom},prefs);
   const [description,path]=walkExamples[style]||walkExamples.observer;
   const animate=path&&!prefs.reduced&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
   const motion=animate?'<animateMotion dur="6s" repeatCount="indefinite" path="'+path+'"/>':'';
   hint.innerHTML='<svg viewBox="0 0 112 52" aria-hidden="true">'+
     (path?'<path d="'+path+'" stroke="currentColor" stroke-dasharray="2 3" fill="none"/>':'')+
     '<circle cx="56" cy="26" r="6" fill="none" stroke="currentColor" opacity=".55"/>'+
     '<circle '+(animate?'':'cx="56" cy="26"')+' r="3.5" fill="#fff">'+motion+'</circle></svg>'+
     '<div><strong>'+esc(cap(style))+'</strong><br>'+esc(description)+'</div>';
 };
 choice.onchange=update;
 personality.addEventListener('input',update);
 update();
}
function customise(a){
 const c={name:a.name,creature:a.creature,color:a.color||colours[a.creature],useColor:!!a.custom?.color,walkStyle:a.custom?.walkStyle||'auto',face:a.face,energy:a.energy,personality:a.custom?.personality||a.personality||styles[a.creature],communication:a.custom?.communication||'Default',notify:a.custom?.notify!==false};
 const box=modal('Customise '+a.name,'<p>Appearance and presentation are local. Participating agents can read preferences when polling their inbox. Their behaviour depends on the host.</p>',[['Reset',async()=>{await personalise(a.id,{name:'',creature:'',color:'',energy:'',face:'',walkStyle:'auto',personality:'',communication:'Default',notify:true});closeDialog()}],['Save',async()=>{const data=read();if(data.personality===c.personality&&!a.custom?.personality)data.personality='';if(!data.useColor&&data.color===c.color)data.color='';delete data.useColor;await personalise(a.id,data);closeDialog()},'primary']]);
 const read=fields(box,[['name','Display name','text'],['creature','Celestial form',Object.keys(colours)],['color','Custom colour','color'],['useColor','Use custom colour','checkbox'],['energy','Energy',['natural','rings','comet','embers','halo','quiet']],['face','Face',['classic','wide','gentle','tiny','sparkle']],['personality','Personality','text'],['walkStyle','Wandering style',['auto',...Object.keys(walkExamples)]],['communication','Communication',['Default','Concise','Detailed','Conversational','Technical']],['notify','Notify me','checkbox']],c);
 showWalkExample(box,a);
}
function manage(a){
 const box=modal('Manage '+a.name,'<p>Actions require support from this agent. Requests enter its local inbox. Acknowledgement confirms receipt only.</p><textarea id="instruction" placeholder="Assignment or change of direction" rows="3" style="width:100%"></textarea><div class="line" style="margin:14px 0"></div>');
 const line=box.querySelector('.line');
 for(let action of ['assign','reassign','redirect','pause','resume','stop','recall','review','collaborate','spawn','summary']){
  const allowed=!preview&&a.capabilities?.includes(action)&&(!ended(a)||action==='recall');
  let b=button(cap(action),()=>{
   const text=$('#instruction').value.trim()||'Please '+action+'.';
   const sendRequest=async()=>{await change('manage',{targets:[a.id],action,text});closeDialog();toast('Request queued · Awaiting the agent')};
   if(['stop','reassign','spawn','recall','pause'].includes(action))confirmAction(cap(action),'Queue this action for '+a.name+'?',sendRequest);
   else return sendRequest();
  },action==='stop'?'danger':'secondary',!!allowed);
  b.title=allowed?'Queue a request':'Unavailable for this agent';line.append(b);
 }
 box.insertAdjacentHTML('beforeend','<p>Dimmed controls are unavailable. Use chat to ask for a change directly.</p>');
}
function personLabel(id){
 if(id==='@user')return prefs.display||'You';
 if(id==='@observer')return 'File watcher';
 const who=agent(id);
 if(!who)return id?'Former participant':'No parent reported';
 return who.name+((state.agents.some(a=>a.name===who.name&&a.id!==id)&&who.started)?' ('+stamp(who.started).slice(-8)+')':'');
}
function plainReport(value){
 return String(value||'').replace(/\b(?:[\da-f]{32}|[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\b/ig,key=>key===state.session?session().name:agent(key)?personLabel(key):'reference');
}
function agentBrief(a){
 const hierarchy=a.parent?'Reports to '+personLabel(a.parent):/coordinator/i.test(a.role||'')?'Coordinator':'';
 const issue=a.blockers?.[0]||a.difficulties;
 const facts=[['Assignment',a.task||a.role],[a.status==='completed'?'Result':'Latest update',a.public_summary||a.activity]];
 if(!ended(a)&&issue)facts.push([a.blockers?.length||a.displayStatus==='blocked'?'Blocked by':'Difficulty',issue]);
 if(!ended(a)&&a.need)facts.push(['Needs',a.need]);
 else if(!ended(a)&&a.pending?.length)facts.push(['Next',a.pending[0]]);
 else if(a.reason&&(!a.mood||prefs.moods||ended(a)))facts.push(['Why',a.reason]);
 const seen=new Set();
 const prior=TeamBoard.earlier(a);
 if(prior)facts.push(['Earlier result',prior.text]);
 return '<section class="agentBrief"><div><strong>'+esc(publicState(a))+'</strong><small>'+esc(hierarchy)+'</small></div>'+
 facts.map(([kind,value])=>{
   const v=plainReport(value).trim();
   if(!v||seen.has(v))return '';
   seen.add(v);return '<p title="'+esc(v)+'"><b>'+kind+'</b> '+esc(v)+'</p>';
 }).join('')+'<button class="openTeamBoard">View team board ›</button></section>';
}
function fillBrief(container,a){
 const html=agentBrief(a);
 if(container.dataset.summary===html)return;
 container.dataset.summary=html;container.innerHTML=html;
 container.querySelector('.openTeamBoard').onclick=()=>window.openBoard(a.id);
}
// Character copy is separate from real work and the worker's written reports.
const characterCards={
 astra:['The stargazer','Warm · Curious · Organised','I keep an eye on the whole sky. If someone spots something clever, I want you to know who found it.','I stop for comets and often miss the rocket.'],
 verification:['The detective','Observant · Precise · Patient','I like the moment a hunch becomes something we can prove. I’ll tell you what passed and what I still need to check.','A passing probe is a puzzle. A planet can drift right by me.'],
 bridge:['The tinkerer','Practical · Steady · Inventive','I follow a message from one end to the other. When it goes missing, I’ll explain where it got stuck in plain English.','Rockets get my attention. Twin stars rarely do.'],
 interface:['The artist','Expressive · Visual · Thoughtful','I notice the details first. A tiny change to a face, a colour or a line can tell you what’s happening at a glance.','I love the shapes of celestial rays. Asteroids usually pass me by.']
};
function characterProfile(a){
 const key=(a.original||a.name).trim().toLowerCase();
 const card=Object.hasOwn(characterCards,key)?characterCards[key]:['About '+a.name,a.role||'Teammate',a.style,''];
 const [title,traits,voice,detail]=card;
 const box=document.createElement('section');box.className='characterCard';
 box.style.setProperty('--tint',a.color||colours[a.creature]||'#dcb5ff');
 const intro=a.custom?.personality?.trim()||voice;
 box.innerHTML='<h3>'+esc(title)+'</h3><strong>'+esc(traits)+'</strong><p>'+esc(intro)+'</p>'+
  (detail&&prefs.flybys?'<small>'+esc(detail)+'</small>':'')+
  '<small>Wandering style · '+esc(cap(Exploration.walkStyle(a,prefs)))+(prefs.explore?'':' (walks disabled)')+'</small>';
 return box;
}
function profile(body,a){
 const expanded=body.querySelector('.workDetails[open]')?.dataset.agent===a?.id;
 const open=body.querySelector('.technical[open]')?.dataset.agent===a?.id;
 const offset=body.firstElementChild?.scrollTop||0;
 body.innerHTML='<div class="scroll detail"><div class="line"></div><dl></dl></div>';
 const controls=body.querySelector('.line'),dl=body.querySelector('dl');
 controls.classList.add('profileActions');
 function item(name,value){
 const v=Array.isArray(value)?value.join('\n'):value;
 if(v==null||String(v).trim()==='')return;
 dl.insertAdjacentHTML('beforeend','<dt>'+esc(name)+'</dt><dd>'+esc(v)+'</dd>');
 }
 function heading(title){dl.insertAdjacentHTML('beforeend','<h3>'+esc(title)+'</h3>')}
 const byId=personLabel;
 if(!a){
 const list=active(),slots=session().slots;
 controls.append(button('Choose group',chooseGroup,'smallBtn',!!list.length),button('Connect',join,'smallBtn',!preview));
 const astra=list.find(x=>x.creature==='astra');
 if(astra)controls.append(button('Ask Astra for a summary',()=>{select(astra.id);const t=$('.ac-input');t.value='Please summarise the team’s progress, open questions and blockers.';t.dispatchEvent(new Event('input'));t.focus()},'smallBtn'));
 item('Active agents',String(list.length));
 if(Number.isInteger(slots))item('Available slots',String(Math.max(0,slots-list.length)));
 item('Assignments',state.agents.filter(x=>x.status==='completed').length+' completed · '+state.agents.filter(x=>x.status==='failed').length+' failed');
 item('Needs your attention',list.filter(x=>x.attention).map(x=>x.name+' · '+x.need).join('\n')||'No reported requests');
 for(let member of list){
   heading(personLabel(member.id));item('Assignment',member.task||member.activity);
   item('Current activity',member.public_summary||member.activity);
   if(member.parent)item('Reports to',byId(member.parent));
   if(member.dependencies?.length)item('Dependencies',member.dependencies.map(v=>agent(v)?byId(v):plainReport(v)));
   if(member.pending?.length)item('Pending tasks',member.pending);
 }
 }else{
 controls.append(button('Customise',()=>customise(a),'smallBtn'),button('Manage',()=>manage(a),'smallBtn',!preview),button('Follow',()=>Cosmos.follow(a.id),'smallBtn',!ended(a)));
 if(preview){
  const moodsBox=document.createElement('select');moodsBox.title='Preview all expressions';
  moods.forEach(m=>moodsBox.add(new Option(cap(m),m)));moodsBox.value=a.mood;
  moodsBox.onchange=()=>{const d=demo.agents.find(x=>x.id===a.id);d.mood=moodsBox.value;d.reason='Expression study in visual preview.';render()};controls.append(moodsBox);
 }
 if(prefs.personality)controls.before(characterProfile(a));
 if(a.attention&&a.need){
    const need=document.createElement('p');need.className='requestNow';need.textContent=a.need;
    controls.before(need);
 }
 const details=document.createElement('details');
 details.className='workDetails';details.dataset.agent=a.id;details.open=expanded;
 const label=document.createElement('summary');label.textContent='Current work and activity';
 const brief=document.createElement('div');dl.before(details);
 details.append(label,brief,dl);fillBrief(brief,a);
 if(prefs.rapportEnabled&&!preview){
   const box=document.createElement('div');controls.after(box);Rapport.mount(box,a);
 }
 heading('Status');
 if(a.started){
   const sec=Math.max(0,Math.floor(((ended(a)?a.seen:Date.now()/1000)-a.started)));
   item(ended(a)?'Time to last contact':'Time since activation',sec<60?sec+' s':sec<3600?Math.floor(sec/60)+' min':Math.floor(sec/3600)+' h '+Math.floor(sec%3600/60)+' min');
 }
 item('Status source',preview?'Visual preview':a.inferred?'Inferred from missed contact':'Participant report · '+a.source);
 if(prefs.moods){heading('Simulated mood');if(a.showMood)item(cap(a.mood)+' · '+a.moodSource,plainReport(a.reason));else item('Agent choice','No expression reported.')}
 if(prefs.moods){
   const past=state.events.filter(e=>e.agent===a.id&&e.type==='expression'&&e.text!==cap(a.mood)+' · '+a.reason).slice(-3).reverse();
   for(const e of past)item('Earlier · '+stamp(e.time),plainReport(e.text));
 }
 heading('Working conditions');
 item('Current conditions',a.conditions||publicState(a));
 item('Reported confidence',a.confidence);
 item('Current difficulties',a.difficulties||a.blockers?.join('\n')||'No difficulty reported.');
 item('What is helping',a.helps);
 item('What would help',a.need||'No request reported.');
 item('Suggested changes',a.improvements);
 item('Recent achievements',a.completed?.slice(-3));
 if(prefs.personality)item('Personality style',a.style);
 if(!prefs.personality)item('Wandering style',cap(Exploration.walkStyle(a,prefs))+(prefs.explore?'':' (walks disabled)'));
 item('Working preferences',a.preferences);item('Communication preference',a.custom?.communication||'Default');
 heading('Collaboration');
 if(a.parent)item('Delegated by',byId(a.parent));
 const team=state.agents.filter(child=>child.parent===a.id);
 if(team.length)item('Delegated work',team.map(child=>byId(child.id)+' · '+(child.task||child.role)+' ('+publicState(child)+')'));
 item('Collaborators',a.collaborators?.map(byId));item('Dependencies',a.dependencies?.map(v=>agent(v)?byId(v):plainReport(v)));item('Pending work',a.pending);item('Recent findings',a.findings);item('Files reported',a.files);item('Completed work',a.completed);
 heading('Session');item('Model',a.model);item('Reasoning configuration',a.reasoning);item('Reported resources',a.resources);
 if(a.started)item('Activated',stamp(a.started));
 if(a.seen)item('Last contact',stamp(a.seen));
 details.insertAdjacentHTML('afterend','<details class="technical" data-agent="'+esc(a.id)+'" '+(open?'open':'')+'><summary>Technical details</summary><dl><dt>Registered name</dt><dd>'+esc(a.original)+'</dd><dt>Agent ID</dt><dd>'+esc(a.id)+'</dd><dt>Session ID</dt><dd>'+esc(state.session)+'</dd></dl></details>');
 }
 for(const title of dl.querySelectorAll('h3'))if(!title.nextElementSibling||title.nextElementSibling.tagName==='H3')title.remove();
 body.firstChild.scrollTop=offset;
}
async function watchPanel(op='watching'){
 const {files}=await call(op,{session:state.session});
 const box=modal('Local file activity','<p>Choose files to watch during this live session. Astra records change notifications and the path, without reading the contents or guessing who made the change.</p><p>Watching stops when you change or archive sessions or close Astra. A deleted file may need to be added again.</p>',
  [['Stop watching all',()=>watchPanel('unwatch'),'secondary',!!files.length],['Choose file',()=>watchPanel('watch'),'primary']]);
 for(let file of files){const p=document.createElement('pre');p.textContent=file;box.append(p)}
}
function activityEntries(){
 const list=[], latest=new Map(), mapped=new Set(), messages=new Map(state.messages.map(m=>[m.id,m]));
 for(const row of state.events){
   const e={...row};
   if(e.type==='ack'||!prefs.moods&&e.type==='expression')continue;
   if(['message','collaboration','request','decision'].includes(e.type)){
     const mid=Number(e.details?.match(/^Message (\d+)/)?.[1]),m=messages.get(mid);
     if(m){
       if(mapped.has(mid))continue;
       mapped.add(mid);
       e.participants=[m.sender,...m.targets];e.route=personLabel(m.sender)+' → '+m.targets.map(personLabel).join(', ');
       e.text=m.text||m.choice||m.action||m.attachments?.map(f=>f.name).join(', ')||'Shared a message';
       e.details='';
       e.delivery=m.targets.map(to=>personLabel(to)+(m.receipts?.[to]?' acknowledged at '+stamp(m.receipts[to]):' · awaiting receipt')).join('\n');
     }else if(mid||/^Peer \w+ queued for /.test(e.text)){
       e.text=plainReport(e.text).replace(/^Peer (\w+) queued for /,'Sent to ');
       e.details='';
     }
   }
   if(e.type==='registered'||e.type==='reconnected')e.text=e.type==='registered'?'Joined the session.':'Checked in again.';
   if(/^Status reported as /.test(e.text)&&['working','idle'].includes(e.type))continue;
   if(!e.route){
     const prior=latest.get(e.agent);
     if(prior&&prior.text===e.text&&prior.severity===e.severity&&prior.details===e.details&&Math.abs(e.time-prior.time)<4)continue;
     latest.set(e.agent,e);
   }
   list.push(e);
 }
 return list;
}
function eventLook(e){
 if(e.severity==='error'||['failed','blocked','attention'].includes(e.type))return ['alert','M12 3 22 20H2ZM12 9v5m0 3v.5'];
 if(e.type==='work_bubble')return ['thought','M8 16a6 6 0 0 1 0-12h8a6 6 0 0 1 0 12H11M8 18.5v.15M5 21.5v.15M7 10h.1M12 10h.1M17 10h.1'];
 if(e.type==='expression')return ['feeling',StellarArt.moodMark(String(e.text).split(/[^a-z]/i)[0].toLowerCase()).d];
 if(e.route||['message','collaboration','handoff'].includes(e.type))return ['letter','M3 5h18v14H3ZM3 5l9 8 9-8'];
 if(e.type==='praise'||e.type==='correction')return ['feedback','M12 3l3 6 7 1-5 5 1 6-6-3-6 3 1-6-5-5 7-1Z'];
 if(/^(completed|verified|tests?_passed|resolved|validation|build_passed)$/.test(e.type))return ['done','M4 12l5 5L20 6'];
 if(['registered','reconnected','disconnected','parent'].includes(e.type))return ['link','M10 14c3 3 5 1 8-2l2-2a5 5 0 0 0-7-7l-3 3M14 10c-3-3-5-1-8 2l-2 2a5 5 0 0 0 7 7l3-3'];
 return ['work','M4 8h16v12H4ZM8 8V5h8v3M4 13h16m-8-1v3'];
}
function eventHeader(e,label){
 const [theme,path]=eventLook(e);
 return '<article class="event typedEvent '+esc(e.severity||'info')+'" data-theme="'+theme+'">'+
  '<div class="eventHeading"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+esc(path)+'"/></svg>'+
  '<b>'+esc(label)+'</b><time>'+stamp(e.time)+'</time></div>';
}
function activity(box,id){
 const entries=activityEntries();
 const key=state.session+'|'+(id||'*')+session().archived;
 if(box.dataset.filterId!==key||!box.querySelector('.events')){
 box.dataset.filterId=key;
 box.innerHTML='<div class="line"><h3 style="margin:0;flex:1">Activity</h3></div><div class="filter"></div><div class="events"></div>';
 const line=box.querySelector('.line');
 const filter=box.querySelector('.filter');
   const team=button('Team messages',()=>{
     const on=team.getAttribute('aria-pressed')!=='true';
     bubbles.setAttribute('aria-pressed','false');bubbles.textContent='Work bubbles';
     team.setAttribute('aria-pressed',String(on));
     team.textContent=on?'All activity':'Team messages';
     activity(box,id);
   },'smallBtn');
   team.classList.add('onlyTeam');
   team.setAttribute('aria-pressed','false');line.append(team);
   const bubbles=button('Work bubbles',()=>{
     const on=bubbles.getAttribute('aria-pressed')!=='true';
     team.setAttribute('aria-pressed','false');team.textContent='Team messages';
     bubbles.setAttribute('aria-pressed',String(on));bubbles.textContent=on?'All activity':'Work bubbles';
     activity(box,id);
   },'smallBtn');
   bubbles.classList.add('onlyBubbles');
   bubbles.setAttribute('aria-pressed','false');line.append(bubbles);
 if(id){
   const toggle=button('Filters',()=>{filter.hidden=!filter.hidden;toggle.textContent=filter.hidden?'Filters':'Hide filters'},'smallBtn');
   line.append(toggle);filter.hidden=true;
 }
 line.append(button('Export session',async()=>{const r=await call('export',{session:state.session});if(r)toast('Saved '+r.name)},'smallBtn',!preview));
 if(box.id==='feed'){
   line.append(button('Watch files',()=>watchPanel(),'smallBtn',!preview&&!session()?.archived),button('Close',()=>$('#activityToggle').click(),'smallBtn'));
   const scope=document.createElement('small');scope.className='ellipsis';scope.style.width='100%';scope.textContent=session().project+' / '+session().name+' · Recent 500 events';line.append(scope)
 }
 for(let [name,title,values] of [['who','All agents',state.agents.map(a=>[a.id,a.name])],['kind','All types',[...new Set(state.events.map(e=>e.type))].map(t=>[t,t])],['level','All levels',['info','warning','error'].map(t=>[t,cap(t)])],['when','All time',[[3600,'Last hour'],[86400,'Last day'],[604800,'Last week']]]]){
 if(name==='who'&&id)continue;
 const el=document.createElement('select');el.dataset.filter=name;el.title=title;el.add(new Option(title,''));for(let [v,t] of values)el.add(new Option(t,v));filter.append(el);
 }
 filter.insertAdjacentHTML('beforeend','<input type="search" placeholder="File, task or text" aria-label="Find file, task or text" data-filter="query"><label class="showReceipts"><input type="checkbox"> Show receipts</label>');
 filter.oninput=()=>activity(box,id);
 }
 for(let [key,items] of [['who',[...state.agents.map(a=>[a.id,personLabel(a.id)]),['@observer','File watcher'],['@user',prefs.display]]],['kind',[...new Set(entries.map(e=>e.type))].map(t=>[t,cap(t.replaceAll('_',' '))])]]){
   const select=box.querySelector('[data-filter="'+key+'"]');if(!select)continue;
   const keyString=JSON.stringify(items);
   if(select.dataset.items!==keyString){
     const val=select.value;select.length=1;items.forEach(([v,t])=>select.add(new Option(t,v)));
     select.value=val;if(select.selectedIndex<0)select.selectedIndex=0;
     select.dataset.items=keyString;
   }
 }
 const target=box.querySelector('.events'),f=Object.fromEntries(Array.from(box.querySelectorAll('[data-filter]')).map(n=>[n.dataset.filter,n.value]));
 const who=id||f.who, show=box.querySelector('.showReceipts input').checked;
   if(box.querySelector('.onlyBubbles')?.getAttribute('aria-pressed')==='true'){
     const updates=(state.bubbleHistory||entries.filter(e=>e.type==='work_bubble')).filter(e=>
        (!who||e.agent===who)&&(!f.when||Date.now()/1000-e.time<+f.when)&&
        (!f.query||[e.text,personLabel(e.agent)].join(' ').toLowerCase().includes(f.query.toLowerCase()))).reverse();
     const html=updates.map(e=>eventHeader({...e,type:'work_bubble'},personLabel(e.agent)+' · Work bubble')+'<p>'+esc(e.text)+'</p></article>').join('')||
       '<p class="teamIntro">No saved work bubbles here yet. New bubbles appear here when shown in the universe.</p>';
     if(target.dataset.key!==html){target.dataset.key=html;target.innerHTML=html;target.scrollTop=0}
     return;
   }
   if(box.querySelector('.onlyTeam')?.getAttribute('aria-pressed')==='true'){
     const posts=state.messages.filter(m=>TeamBoard.shared(m)&&(!who||m.sender===who||m.targets.includes(who))
       &&(!f.when||Date.now()/1000-m.time<+f.when)
       &&(!f.query||[m.text,m.choice,m.action,personLabel(m.sender),...m.targets.map(personLabel)].join(' ').toLowerCase().includes(f.query.toLowerCase()))).reverse();
     const marker=JSON.stringify([posts.map(m=>[m.id,m.acked]),state.agents.map(a=>[a.id,a.name]),who,f.query,f.when,prefs.display]);
     if(target.dataset.key!==marker){
       const y=target.dataset.key?.startsWith('[')?target.scrollTop:0;
       target.dataset.key=marker;
       const note=document.createElement('p');
       note.textContent=posts.length?'Team messages · Newest first':'No shared messages match this view.';
       note.className='teamIntro';
       target.replaceChildren(note,...posts.map(m=>TeamBoard.card(m,true)));
       target.scrollTop=y;
     }
     return;
   }
 const items=entries.filter(e=>(!who||e.agent===who||e.participants?.includes(who))&&(!f.kind||e.type===f.kind)&&(!f.level||e.severity===f.level)&&(!f.when||Date.now()/1000-e.time<+f.when)&&(!f.query||[e.text,e.task,e.details,e.route,personLabel(e.agent)].join(' ').toLowerCase().includes(f.query.toLowerCase()))).reverse();
 const selectedAgent=id&&agent(id);
 const lead=selectedAgent?'<div class="briefSlot">'+agentBrief(selectedAgent)+'</div>':'';
 const html=lead+(items.map(e=>{
   const label=e.route||[id?'':personLabel(e.agent),cap(e.type.replaceAll('_',' '))].filter(Boolean).join(' · ');
   return eventHeader(e,label)+'<p>'+esc(plainReport(e.text))+'</p>'+
     (show&&e.delivery?'<small class="delivery">'+esc(e.delivery)+'</small>':'')+
     (e.details&&['praise','correction','handoff'].includes(e.type)&&agent(e.details)?'<small>For '+esc(personLabel(e.details))+'</small>':e.details?'<details><summary>Details</summary><pre>'+esc(plainReport(e.details))+'</pre></details>':'')+'</article>';
 }).join('')||'<p>'+(preview?'Visual preview has no operational events.':'No matching events in this session.')+'</p>');
 if(target.dataset.key!==html){
   const y=target.scrollTop;target.dataset.key=html;target.innerHTML=html;
   if(selectedAgent)target.querySelector('.openTeamBoard').onclick=()=>window.openBoard(id);
   target.scrollTop=y;
 }
}
