/* One view of genuine bridge traffic. Reading the board never acknowledges
   another agent's messages or promotes a direct chat to a group post. */
window.TeamBoard=(()=>{
 const {shared,direct}=Conversations;
 const historyFor=id=>state.conversations.run(id);
 const name=id=>id==='@user'?prefs.display||'You':agent(id)?.name||'Past agent';
 const names=m=>m.targets.map(name).join(', ');
 const runs=()=>state.boards||[];
 const latest=()=>runs().findLast(live);
 const runTitle=b=>b.title||'Team discussion';
 const runDate=b=>b.started?stamp(b.started):'Earlier run';
 const inPost=(m,id)=>m.sender===id||m.targets.includes(id);
 const live=b=>!!b&&!session()?.archived&&!preview&&b.ended==null&&
   state.agents.some(a=>a.board===b.id&&!ended(a));
 let sessionKey='',runId='',stampKey='',historyKey='',limit=80,privateId='';
 let browsing=false,follow=false,folderKey='',scroll=0;
 const folderIcon='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M2 7a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z" stroke="currentColor" fill="#b18ef92b" stroke-width="1.6"/></svg>';
 function node(tag,cls,text){
   const element=document.createElement(tag);element.className=cls;
   if(text!=null)element.textContent=text;return element;
 }
 function title(m){return name(m.sender)+' → '+names(m)}
 function earlier(a){
   return state.events.findLast(e=>e.agent===a.id&&e.type==='completed'&&e.task&&e.task!==a.task);
 }
 // Use the original run assigned by Astra. An agent can join another team
 // later, so its present membership cannot identify the source of an update.
 function updatesFor(board,posts){
   const key=(id,text)=>JSON.stringify([id,text.trim().replace(/\s+/g,' ').toLocaleLowerCase()]);
   const seen=new Set(posts.filter(m=>m.text).map(m=>key(m.sender,m.text)));
   const updates=[];
   for(const e of historyFor(board).updates){
     if(!e.board||e.board!==board||e.agent==='@user'||!agent(e.agent)||
        (e.source!=null&&e.source!=='Astra')||(e.type!=null&&e.type!=='work_bubble')||
        !Number.isFinite(e.time)||e.id==null||typeof e.text!=='string'||!e.text.trim())continue;
     const marker=key(e.agent,e.text);
     if(seen.has(marker))continue;
     seen.add(marker);
     updates.push({updateId:e.id,sender:e.agent,targets:[],text:e.text.trim(),time:e.time});
   }
   return updates;
 }
 function speakerButton(a){
   const b=node('button','teamFace');
   b.type='button';b.innerHTML=portrait(a,54);
   b.title='View profile for '+a.name;b.setAttribute('aria-label',b.title);
   b.onclick=()=>select(a.id,'profile');
   return b;
 }
 function updateRow(post){
   const a=agent(post.sender);
   const row=node('article','boardUpdate'),bar=node('div','updateHeading');
   row.dataset.update=post.updateId;
   row.style.setProperty('--speaker',a?.color||colours[a?.creature]||'#dcb5ff');
   bar.append(node('strong','',name(post.sender)),node('span','','Work update'),node('time','',stamp(post.time)));
   if(a)row.append(speakerButton(a));
   const content=node('section','updateBody');
   content.append(bar,node('p','',post.text));row.append(content);
   return row;
 }
 function renderHistory(){
   const past=runs().filter(b=>!live(b)).reverse();
   const groups=new Map(),counts=new Map();
   for(const b of past){
     const {shared,privateChats}=historyFor(b.id);
     groups.set(b.id,new Map(Array.from(privateChats,([id,posts])=>[id,posts.length])));
     counts.set(b.id,shared.length);
   }
   const key=JSON.stringify([state.session,past,[...counts],Array.from(groups.values(),g=>[...g]),state.agents.map(a=>a.name),state.agents.some(ended)]);
   if(key===historyKey)return;
   historyKey=key;
   const target=$('#boardHistory');
   const expanded=new Set([...target.querySelectorAll('details[open]')].map(e=>e.dataset.key));
   target.replaceChildren();
   if(!past.length)return;
   target.append(node('h4','','PAST TEAMS'));
   for(const b of past){
     const folder=node('details','runFolder'),item=node('summary','runEntry'),label=node('span','');
     folder.dataset.key=state.session+'/'+b.id;
     folder.open=expanded.has(folder.dataset.key);
     item.innerHTML=folderIcon;
     item.title=runDate(b)+' · '+runTitle(b);
     label.append(node('strong','',runTitle(b)),node('small','',runDate(b)));
     item.append(label);
     folder.append(item);
     const add=(text,id,n)=>{
       const link=node('button','runChild'),count=node('small','',String(n));
       link.append(node('span','',text),count);
       link.title=text+' · '+runTitle(b);
       link.onclick=()=>openRun(b.id,'',80,id);
       folder.append(link);
     };
     add('Team board','',counts.get(b.id)||0);
     for(const [id,total] of groups.get(b.id))add('Chat with '+name(id),id,total);
     target.append(folder);
   }
   if(state.agents.some(ended))target.append(node('h4','','PAST AGENTS'));
 }
 function locate(m){
   if(!openRun(m.board,'',state.messages.length+(state.bubbleHistory?.length||0),direct(m)))return;
   const hit=$('#boardList [data-message="'+Number(m.id)+'"]');
   hit?.scrollIntoView({block:'center'});hit?.focus();hit?.classList.add('found');
   setTimeout(()=>hit?.classList.remove('found'),1400);
 }
 function card(m,small=false,previous=null,images=null){
   const a=agent(m.sender);
   const article=node('article',small?'teamMessage compact':'teamMessage');
   article.dataset.message=m.id;article.tabIndex=-1;
   article.style.setProperty('--speaker',a?.color||colours[a?.creature]||'#dcb5ff');
   if(!small&&a)article.append(speakerButton(a));
   else if(!small&&m.sender==='@user')article.append(profileIcon());
   const body=node('section','messageBody'),bar=node('div','messageBar');
   const source=state.conversations.parentOf(m);
   const parent=Conversations.showQuote(m,source,previous)?source:null;
   const byline=node('strong','authorLine',name(m.sender));
   const audience=parent?' replied to '+name(parent.sender):
     m.group||m.targets.length>1?' to the team':' to '+names(m);
   byline.append(node('span','audience',audience));
   byline.title='Sent to '+names(m);
   bar.append(byline,node('time','',stamp(m.time)));
   body.append(bar);
   if(parent){
     const message=(parent.text||parent.choice||parent.attachments?.[0]?.name||'Attachment').trim();
     const context=m.board===parent.board?message.slice(0,175)+(message.length>175?'…':''):'Open the original board';
     article.classList.add('isReply');
     const quote=node('button','quotedPost');
     quote.style.setProperty('--original',agent(parent.sender)?.color||'#dcb5ff');
     quote.innerHTML='<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 3 10l7 7M3 10h8q10 0 10 10"/></svg>';
     quote.append(node('b','',name(parent.sender)),node('span','',context));
     quote.title='Jump to the original message from '+name(parent.sender);
     quote.onclick=()=>locate(parent);
     body.append(quote);
   }
   body.append(node('p','',m.text||m.choice||m.action||'Shared an attachment.'));
    for(const f of m.attachments||[]){
      if(/\.mp4$/i.test(f.path||'')){
        body.append(button('Play in Windows · '+f.name,()=>call('preview',{path:f.path}),'smallBtn'));
      }else body.append(m.sender==='@user'&&Screenshots.owns(f)?Screenshots.tile(f,null,images):node('small','fileLabel',f.name));
    }
   const recipients=m.targets.filter(t=>t!=='@user');
   const ack=recipients.filter(t=>m.acked?.includes(t));
   const answers=state.conversations.answersTo(m);
   const received=answers.length?'Answered by '+[...new Set(answers.map(r=>name(r.sender)))].join(', '):
    ack.length?'Received by '+ack.map(name).join(', ')+(ack.length<recipients.length?' · Others queued':''):
    recipients.length?'Queued for '+recipients.map(name).join(', '):'Sent to you';
   const away=recipients.filter(id=>!ack.includes(id)&&agent(id)&&ended(agent(id)));
   const status=away.length&&!answers.length?
     (ack.length?'Received by '+ack.map(name).join(', ')+' · ':'')+
     'Queued · '+away.map(name).join(', ')+(away.length===1?' has left':' have left'):received;
   body.append(node('small','receipt',(small?'Team conversation · ':'')+status));
   if(small&&m.board){
     const b=runs().find(b=>b.id===m.board);
     if(b){
       const link=node('button','openRun','Open board · '+runTitle(b));
       link.title=runDate(b)+' · '+runTitle(b);
       link.onclick=()=>locate(m);body.append(link);
     }
   }
   article.append(body);return article;
 }
 let expiry;
 function typing(run,posts){
   clearTimeout(expiry);
   const output=$('#boardTyping'),now=Date.now()/1000;
   const writers=!run||!live(run)||privateId?[]:state.agents.filter(a=>
     a.board===run.id&&!ended(a)&&a.typing_until>now&&posts.some(m=>
       m.id===a.typing_reply&&m.board===run.id&&m.targets.includes(a.id)&&
       (m.sender==='@user'?m.group&&!a.typing_board:
         a.typing_board===run.id&&shared(m)&&agent(m.sender)?.board===run.id)));
   const list=$('#boardList'),bottom=list.scrollHeight-list.scrollTop-list.clientHeight<35;
   output.hidden=!writers.length;
   const names=writers.map(a=>a.name);
   const line=names.length>3?names.slice(0,2).join(', ')+' and '+(names.length-2)+' others':
     new Intl.ListFormat('en-GB').format(names);
   // Leave the animated dots and live region intact between snapshot polls.
   const label=names.length?line+(names.length===1?' is typing':' are typing'):'';
   const text=output.querySelector('span');
   if(text.textContent!==label){
     text.textContent=label;
     output.title=names.join(', ');
     if(bottom)list.scrollTop=list.scrollHeight;
   }
   if(writers.length)expiry=setTimeout(()=>refresh(),Math.max(30,1000*(Math.min(...writers.map(a=>a.typing_until))-now)+10));
 }
 function close(){
   typing(null,[]);
   $('#board').hidden=true;$('#boardToggle').classList.remove('selected');
   $('#sky').classList.remove('boardOpen');stampKey='';
 }
 function openBoard(id=''){
   const assigned=id&&agent(id)?.board;
   const related=id&&new Set(state.messages.filter(m=>shared(m)&&inPost(m,id)).map(m=>m.board));
   const run=id&&(runs().find(b=>b.id===assigned)||runs().findLast(b=>b.root===id||related.has(b.id)));
   return openRun(run?.id||latest()?.id,id);
 }
 function directory(current){
   const list=$('#boardFolders'),query=$('#folderSearch').value.trim().toLocaleLowerCase();
   $('#board header h2').textContent='Team boards';
   $('#boardState').textContent=current?'Live':session()?.archived?'Archived':'No live team';
   $('#boardState').classList.toggle('live',!!current);
   $('#folderHint').textContent=current?'Choose a live board or revisit a past team.':
     session()?.archived?'This session is archived. You can still read its team boards.':
     'A live board will open here when agents connect.';
   const rows=runs().slice().reverse().map(b=>({
     b, now:live(b), count:historyFor(b.id).shared.length,
     who:[...new Set([b.root,...historyFor(b.id).people].map(name))].join(', '),
     when:b.started?new Date(b.started*1000).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Earlier run'
   })).sort((a,b)=>Number(b.now)-Number(a.now));
   const key=JSON.stringify([state.session,query,rows]);
   if(key===folderKey){list.scrollTop=scroll;return}
   folderKey=key;
   const frag=document.createDocumentFragment();
   let group='';
   for(const {b,now,count,who,when} of rows){
     if(query&&![runTitle(b),when,who].join(' ').toLocaleLowerCase().includes(query))continue;
     const heading=now?'LIVE NOW':'PAST TEAMS';
     if(heading!==group){group=heading;frag.append(node('h3','folderGroup',group))}
     const item=node('button','boardFolder'+(now?' online':''));
     const emblem=node('i','folderGlyph'),info=node('span','folderInfo');
     emblem.innerHTML=folderIcon;
     info.append(node('strong','',runTitle(b)),node('small','',when+' · '+who));
     const arrow=node('i','folderArrow');arrow.innerHTML=icon('down',18);
     item.append(emblem,info,node('small','folderTotal',count===1?'1 message':count+' messages'),arrow);
     item.title=runTitle(b)+' · '+when+' · '+who;
     item.onclick=()=>{scroll=list.scrollTop;showRun(b.id);};
     frag.append(item);
   }
   if(!frag.childNodes.length)frag.append(node('p','boardBlank',query?'No boards match your search.':'No saved boards in this session yet.'));
   list.replaceChildren(frag);
   list.scrollTop=scroll;
 }
 function showRun(id,who='',size=80,person=''){
   runId=id||'';privateId=person;limit=size;stampKey='';
   browsing=!runId;
   follow=browsing?!latest():!person&&live(runs().find(b=>b.id===runId));
   $('#boardSearch').value='';
   refresh(true,who);
 }
 function clearFolders(){
   folderKey='';scroll=0;$('#folderSearch').value='';$('#boardFolders').replaceChildren();
 }
 function openRun(boardId,who='',size=80,person=''){
   if(boardId&&!runs().some(b=>b.id===boardId))return false;
   if(immersive)universeView();
   if(!$('#shade').hidden)closeDialog();
   if(!$('#feed').hidden)$('#activityToggle').click();
   select(null);$('#board').hidden=false;$('#boardToggle').classList.add('selected');$('#sky').classList.add('boardOpen');
   sessionKey=state.session;clearFolders();showRun(boardId,who,size,person);
   return true;
 }
 function refresh(force=false,who){
   renderHistory();
   const current=latest();
   const total=current ? historyFor(current.id).shared.length : 0;
   const counter=$('#boardToggle small');
   counter.textContent=total||'';
   counter.dataset.unit=total===1?'post':'posts';
   counter.title=total+' team posts in this run';
   $('#boardToggle').classList.toggle('hasLive',!!current);
   $('#boardToggle').title=current?'Open live team board (Ctrl+Shift+M)':'Browse saved team boards (Ctrl+Shift+M)';
   if($('#board').hidden)return;
   if(state.session!==sessionKey){close();return}
   const run=runs().find(b=>b.id===runId);
   // Follow the active team only while waiting or viewing live traffic.
   // Reading a specific archived conversation is an explicit choice.
   if(browsing&&!current)follow=true;
   const waitingForTeam=browsing&&follow&&current;
   const teamFinished=!browsing&&follow&&!live(run);
   if(waitingForTeam||teamFinished||(!browsing&&!run)){
     clearFolders();return showRun(current?.id);
   }
   $('#board').classList.toggle('folderMode',browsing);
   $('#board').setAttribute('aria-label',privateId?'Private chat history':browsing?'Team board folders':'Team board');
   $('#boardFolders').hidden=$('#folderTools').hidden=!browsing;
   $('#boardList').hidden=$('#allBoards').hidden=$('#board .boardTools').hidden=$('#board .boardBottom').hidden=browsing;
   $('#goLive').hidden=!current||runId===current.id&&!privateId;
   if(browsing){
     typing(null,[]);
     $('#boardRun').hidden=true;$('#boardRun').replaceChildren();
     $('#boardList').replaceChildren();$('#boardCount').textContent=$('#boardRange').textContent='';
     $('#postTeam').disabled=$('#postTeam').hidden=true;
     directory(current);return;
   }
   const history=run&&historyFor(run.id);
   const posts=!history ? [] : privateId ? history.privateChats.get(privateId)||[] : history.shared.slice();
   if(run&&!privateId){
     posts.push(...updatesFor(run.id,posts));
     posts.sort((a,b)=>a.time-b.time);
   }
   $('#board header h2').textContent=privateId?'Chat with '+name(privateId):'Team board';
   $('#boardWho').hidden=!!privateId;
   typing(run,posts);
   const picker=$('#boardWho'),list=$('#boardList'),query=$('#boardSearch').value.toLocaleLowerCase().trim();
   const key=JSON.stringify([runId,privateId,runs(),posts.map(m=>m.updateId!=null?['update',m.updateId]:[m.id,m.acked]),state.agents.map(a=>[a.id,a.name,a.status,a.board]),session()?.archived,query,picker.value,limit,prefs.display,prefs.avatar,bootInfo?.pictureRevision]);
   if(!force&&stampKey===key)return;
   const bottom=force||list.scrollHeight-list.scrollTop-list.clientHeight<35;
   stampKey=key;
   const menu=$('#boardRun');
   menu.replaceChildren(...runs().slice().reverse().map(b=>new Option((live(b)?'Live':'History')+' · '+runDate(b)+' · '+runTitle(b),b.id)));
   menu.hidden=!run||!!privateId;
   menu.value=runId;
   menu.title=run?runTitle(run):'';
   $('#boardState').textContent=privateId?'Private history':live(run)?'Live':run?'Read-only':'No runs yet';
   $('#boardState').classList.toggle('live',!privateId&&live(run));
   $('#boardRange').textContent=run?runDate(run)+(run.ended?' – '+stamp(run.ended):''):'';
   const val=who??picker.value;
   picker.replaceChildren(new Option('All agents',''));
   for(const a of state.agents.filter(a=>run&&(a.board===run.id||run.root===a.id||posts.some(m=>inPost(m,a.id))))){
     const duplicates=state.agents.some(b=>b.id!==a.id&&b.name===a.name);
     picker.add(new Option(a.name+(duplicates&&a.role?' · '+a.role:''),a.id));
   }
   picker.value=val;if(picker.selectedIndex<0)picker.selectedIndex=0;
   const id=picker.value;
   const filtered=posts.filter(m=>(!id||inPost(m,id))&&(!query||[title(m),m.updateId!=null?'Work update':'',m.text,m.action,m.choice].join(' ').toLocaleLowerCase().includes(query)));
   const updateCount=filtered.filter(m=>m.updateId!=null).length;
   const messageCount=filtered.length-updateCount;
   const start=list.scrollTop;
   const fragment=document.createDocumentFragment();
   if(filtered.length>limit){
    const earlier=node('button','smallBtn',updateCount?'Show earlier entries':'Show earlier messages');
    earlier.onclick=()=>{const h=list.scrollHeight;limit+=80;refresh();list.scrollTop=list.scrollHeight-h};fragment.append(earlier);
   }
   const images=Screenshots.reuse(list);
   let previous=null;
   for(const m of filtered.slice(-limit)){
     if(m.updateId!=null)fragment.append(updateRow(m));
     else{fragment.append(card(m,false,previous,images));previous=m}
   }
   if(!filtered.length)fragment.append(node('p','boardBlank',privateId?'No matching messages.':id||query?'No messages or updates match these filters.':run&&!live(run)?'This run had no team messages or updates.':'Team messages and shared work updates will appear here.'));
   list.replaceChildren(fragment);
   list.scrollTop=force&&id?0:bottom?list.scrollHeight:start;
   $('#boardCount').textContent=messageCount+' '+(messageCount===1?'message':'messages');
   $('#boardUpdates').hidden=!updateCount;
   $('#boardUpdates').textContent=updateCount?updateCount+(updateCount===1?' update':' updates'):'';
   $('#boardSearch').placeholder=privateId?'Search messages':'Search messages and updates';
   $('#boardSearch').setAttribute('aria-label',$('#boardSearch').placeholder);
   $('#postTeam').disabled=$('#postTeam').hidden=!!privateId||!live(run)||!active().length;
   $('#postTeam').textContent='Message entire swarm';
   $('#postTeam').title='Open the group chat with all active agents in this session';
 }
 function mount(){
   $('#board').innerHTML='<header><h2>Team board</h2><small id="boardState"></small><button id="goLive" hidden>Go to live board</button><button id="allBoards">'+folderIcon+'All boards</button><button id="hideBoard" aria-label="Close team board">'+icon('x',25)+'</button></header>'+
    '<div id="folderTools" hidden><p id="folderHint"></p><label>'+icon('search',20)+'<input type="search" id="folderSearch" placeholder="Search by task, agent or date" aria-label="Search team boards"></label></div>'+
    '<div id="boardFolders" role="region" aria-label="Team board folders" hidden></div>'+
    '<select id="boardRun" aria-label="Choose a team board by run"></select>'+
    '<div class="boardTools"><input type="search" id="boardSearch" placeholder="Search messages" aria-label="Search team messages"><select id="boardWho" aria-label="Filter by agent"></select></div>'+
    '<div id="boardList"></div><div id="boardTyping" role="status" aria-atomic="true" hidden><i aria-hidden="true"><b></b><b></b><b></b></i><span></span></div>'+
    '<div class="boardBottom"><div class="boardTotals"><small id="boardCount"></small><small id="boardUpdates" hidden></small></div><small id="boardRange"></small><button class="primary" id="postTeam"></button></div>';
   $('#boardToggle').onclick=()=>$('#board').hidden||privateId?openBoard():close();
   $('#hideBoard').onclick=close;
   $('#boardRun').onchange=()=>showRun($('#boardRun').value);
   $('#allBoards').onclick=()=>showRun('');
   $('#goLive').onclick=()=>showRun(latest()?.id);
   $('#folderSearch').oninput=()=>{scroll=0;directory(latest())};
   $('#boardFolders').onscroll=()=>{if(browsing)scroll=$('#boardFolders').scrollTop};
   $('#boardSearch').oninput=$('#boardWho').onchange=()=>{limit=80;refresh(true)};
   $('#postTeam').onclick=()=>{select('@swarm');Chat.target(null)};
 }
 window.openBoard=openBoard;
 return {shared,card,close,refresh,mount,earlier,openRun};
})();
