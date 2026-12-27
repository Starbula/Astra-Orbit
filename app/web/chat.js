/* Astra's local inbox. No message content is interpreted as HTML or a command. */
(() => {
  'use strict';
  const USER = '@user';
  const drafts = new Map();
  let current,voiceSession=null,voiceNumber=0;
  const glyphs = {
    microphone:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6',
    stop:'M6 6h12v12H6Z',
    paste: 'M9 5H5v16h14V5h-4M9 3h6v4H9zM7 18l3-4 2 2 2-3 3 5M9 11h1',
    clip: 'M20.5 11.6l-8.6 8.6a6 6 0 01-8.5-8.5l9.3-9.3a4.1 4.1 0 015.8 5.8L9.3 17.4a2.1 2.1 0 01-3-3l8.1-8.1',
    send: 'M3 3L22 12L3 21L6 13L15 12L6 11Z',
    copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
    reply: 'M10 5L3 11l7 6v-4c5 0 8 1 11 6 0-7-3-10-11-10z',
    close: 'M5 5l14 14M5 19L19 5',
    search: 'M18 10.5a7.5 7.5 0 11-15 0a7.5 7.5 0 1115 0M16 16l5 5',
    down: 'M5 9l7 7 7-7',
    tick: 'M4 12l5 5 11-11',
    file: 'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4',
    people: 'M16 20v-1a7 5 0 00-14 0v1M13 7a4 4 0 11-8 0 4 4 0 018 0M17 5a3 3 0 010 6M18 14c3 1 4 3 4 6'
  };
  function icon(name, size = 18) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', size); svg.setAttribute('height', size);
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', name === 'send' ? '1' : '1.8');
    svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('fill', name === 'send' ? 'currentColor' : 'none');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', glyphs[name]); svg.append(path);
    return svg;
  }
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function button(label, cls, fn, glyph, size) {
    const node = el('button', cls);
    node.type = 'button';
    node.title = label;
    node.setAttribute('aria-label', label);
    node.append(glyph ? icon(glyph, size) : label);
    node.onclick = fn;
    return node;
  }
  const notify = (view, msg) => view.ctx.toast?.(msg);
  // A render can replace a view while its per-conversation draft is still busy.
  // Keep asynchronous results with that draft, never with the newest chat.
  function visibleDraft(draft) {
    return current?.draft===draft && current.root.isConnected ? current : null;
  }
  function draftWarning(draft, message='') {
    draft.warning=message;
    const view=visibleDraft(draft);
    if(view){
      view.draftAlert.textContent=message;
      view.draftAlert.hidden=!message;
    }
  }
  const short = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 150);
  const sender = (view, id) => id === USER ? view.ctx.userName || 'You' : view.agents.get(id)?.name || 'Past agent';
  const unique = items => Array.from(new Set(items));
  function copy(view, value) {
    const field = el('textarea', 'ac-clipboard');
    const prev = document.activeElement;
    field.value = value;
    document.body.append(field); field.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* Disabled by the host. */ }
    field.remove();
    prev?.focus({preventScroll:true});
    notify(view, copied ? 'Copied' : 'Copy unavailable. Select the text and press Ctrl+C.');
  }

  // A deliberately small, text-node-only Markdown subset with a multi-language lexer.
  const keywords = new Set(('class const let var async await function def return yield from import as if else elif ' +
    'for in while do of break continue switch case default with static public private protected struct interface ' +
    'try finally catch except raise throw and or not is true false null None False True new void pass extends ' +
    'type export using namespace int float string bool select where order by insert update delete create table').split(' '));
  function code(view, text, lang) {
    const block = el('div','ac-code');
    const head = el('div','ac-code-head',lang || 'Code');
    head.append(button('Copy code','ac-icon',()=>copy(view,text),'copy',15));
    const pre = el('pre'), body = el('code');
    const tokens = /(?:#|\/\/)[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\x60[^\x60\n]*\x60|\b(?:\d+(?:\.\d+)?|[a-zA-Z_]\w*)\b/g;
    let cursor = 0;
    if (text.length <= 16000) for (const match of text.matchAll(tokens)) {
      const value = match[0];
      const kind = /^[#/]/.test(value) ? 'comment' : /^["'\x60]/.test(value) ? 'literal'
        : /^\d/.test(value) ? 'number' : keywords.has(value) || keywords.has(value.toLowerCase()) ? 'keyword' : null;
      if (!kind) continue;
      body.append(text.slice(cursor, match.index), el('span','ac-' + kind, value));
      cursor = match.index + value.length;
    }
    body.append(text.slice(cursor));
    pre.append(body); block.append(head,pre); return block;
  }
  function inline(node, text) {
    let cursor = 0;
    const segments = /\x60([^\x60\n]+)\x60|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|\*([^*\n]+)\*|\[([^\]\n]{1,200})\]\((https?:\/\/[^)\s]+)\)/g;
    for (const m of text.matchAll(segments)) {
      node.append(text.slice(cursor,m.index));
      if (m[5]) node.append(el('span','ac-url',m[5]+' ('+m[6]+')'));
      else node.append(el(m[1] ? 'code' : m[2] ? 'strong' : m[3] ? 'del' : 'em', '', m[1]||m[2]||m[3]||m[4]));
      cursor = m.index + m[0].length;
    }
    node.append(text.slice(cursor));
  }
  function markdown(view, node, text) {
    const lines = String(text || '').replace(/\r\n?/g,'\n').split('\n');
    if (lines.length > 1500) { node.append(el('span','ac-plain',text)); return; }
    for (let i=0;i<lines.length;i++) {
      const line = lines[i];
      if (line.startsWith('\x60\x60\x60')) {
        const lang = line.slice(3).trim().slice(0,36), parts = [];
        while (++i < lines.length && !lines[i].startsWith('\x60\x60\x60')) parts.push(lines[i]);
        node.append(code(view,parts.join('\n'),lang));
      } else {
        const heading = /^#{1,6} /, quote = /^> /, bullet = /^\s*[-*] /;
        const row = el('div',heading.test(line) ? 'ac-heading' : quote.test(line) ? 'ac-quote' : 'ac-line');
        inline(row, line.replace(heading,'').replace(quote,'').replace(bullet,'• ') || '\u00a0');
        node.append(row);
      }
    }
  }

  function attachment(view, file, remove) {
    if (remove && Screenshots.owns(file)) return Screenshots.tile(file,remove);
    const item = typeof file === 'string' ? {path:file} : file || {};
    const path = String(item.path || ''), name = item.name || path.split(/[\\/]/).pop() || 'Attachment';
    const wrap = el('div','ac-attachment');
    const bar = el('div','ac-file-bar');
    const video = /\.mp4$/i.test(path);
    const reveal = button((video?'Play in Windows ':'Preview ') + name,'ac-file-name', async () => {
      if (wrap.lastChild !== bar) { wrap.lastChild.remove(); return; }
      reveal.disabled = true;
      try {
        const data = await view.ctx.previewFile(path);
        if (!data || data.opened) return;
        if (/^data:image\/(?:png|webp|jpeg);base64,/.test(data.image || '')) {
          const image = el('img','ac-preview-image');
          image.alt = name; image.src = data.image;
          wrap.append(image);
        } else if (typeof data.text === 'string') wrap.append(el('pre','ac-preview-text',data.text));
        else notify(view, data.error || 'Preview unavailable for this file.');
      } catch(e) { notify(view,e.message || String(e)); }
      finally { reveal.disabled = false; }
    },'file',16);
    reveal.append(el('span','',video?'Play in Windows · '+name:name));
    reveal.title = path || String(name);
    reveal.disabled = !path || !view.ctx.previewFile;
    bar.append(reveal);
    if (path) bar.append(button('Copy path','ac-icon',()=>copy(view,path),'copy',15));
    if (remove) bar.append(button('Remove attachment','ac-icon',remove,'close',16));
    wrap.append(bar); return wrap;
  }
  function revealMessage(view, id) {
    view.draft.query = ''; view.searchInput.value = '';
    const index = view.messages.findIndex(m=>m.id===id);
    if (index < 0) { notify(view, 'The original message is outside this conversation.'); return; }
    view.limit = Math.max(view.limit, view.messages.length-index);
    drawThread(view,true);
    const target = view.rows.get(id);
    target?.scrollIntoView({block:'nearest'});
    if (target && !view.ctx.snapshot.settings?.reducedMotion) {
      target.animate([{opacity:.5},{opacity:1}],{duration:380});
    }
  }
  function excerpt(view, msg) {
    return sender(view,msg.sender) + ' · ' + (short(msg.text) || msg.attachments?.[0]?.name || 'Attachment');
  }
  function setReply(view, message) {
    view.draft.reply = message;
    drawExtras(view); view.input.focus();
  }
  function decisions(view, msg, answered) {
    const cards = el('div','ac-choices');
    for (const raw of msg.choices) {
      const choice = typeof raw === 'string' ? {label:raw} : raw;
      const complex = choice.details || choice.image || choice.file || choice.before != null || choice.after != null;
      const tile = el('div','ac-tile'+(complex ? ' ac-complex':''));
      if (choice.details) tile.append(el('div','ac-details',choice.details));
      for (const field of ['before','after']) if (choice[field] != null) {
        tile.append(el('div','ac-diff-label',field === 'before'?'Before':'After'));
        tile.append(el('pre','ac-diff ac-' + field,choice[field]));
      }
      if (choice.image || choice.file) tile.append(attachment(view, choice.image || choice.file));
      const chosen = answered?.choice === choice.label;
      const btn = button(choice.label,'ac-choice'+(chosen ? ' ac-chosen':''),()=>{
        if (view.draft.sending || answered) return;
        submit(view, {reply:msg.id,choice:choice.label,text:choice.label,targets:[msg.sender],attachments:[]});
      });
      if (/^#[0-9a-f]{6}$/i.test(choice.color || '')) {
        const swatch = el('span','ac-swatch');
        swatch.style.setProperty('--swatch', choice.color);
        btn.prepend(swatch);
      }
      if (chosen) btn.append(icon('tick',16));
      btn.disabled = !!answered || view.locked || view.draft.sending;
      tile.append(btn); cards.append(tile);
    }
    return cards;
  }
  function delivery(view,m) {
    if (view.ctx.preview || m.sender !== USER) return '';
    const targets = m.targets || [], acked = new Set(m.acked || []);
    const count = targets.filter(id=>acked.has(id)).length;
    if (count > 0 && count === targets.length) {
      const time=Math.max(...targets.map(t=>Number(m.receipts?.[t])||0));
      return (count>1?'Read by all':'Read')+(time?' '+new Date(time*1000).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'');
    }
    if (count) return 'Read by '+count+' of '+targets.length;
    return 'Unread';
  }
  function messageRow(view,m,answers,images,previous) {
    const own = m.sender === USER;
    const row = el('div','ac-row ' + (own ? 'ac-out' : 'ac-in'));
    const agent = view.agents.get(m.sender);
    const col = el('div','ac-col');
    if (!own) {
      const avatar = el('div','ac-avatar');
      if (agent && view.ctx.avatar) {
        const art = view.ctx.avatar(agent,43);
        if (typeof art === 'string') avatar.innerHTML = art; // Trusted local avatar renderer only.
        else if (art) avatar.append(art);
      }
      row.append(avatar);
    } else if (view.ctx.profileIcon) {
      row.append(view.ctx.profileIcon());
    }
    {
      const title = own&&!view.ctx.agent ? 'You to ' + (m.targets || []).map(id=>sender(view,id)).join(', ') : sender(view,m.sender);
      col.append(el('div','ac-author',title));
    }
    if (m.action) col.append(el('div','ac-action',m.action));
    const bubble = el('div','ac-bubble');
    if (m.reply != null) {
      const parent = view.byId.get(m.reply);
      if(Conversations.showQuote(m,parent,previous)){
        row.classList.add('ac-response');
        const quote=button('Jump to original message','ac-excerpt',()=>revealMessage(view,m.reply),'reply',18);
        const text=el('span','ac-original');
        text.append(el('strong','','Replying to '+sender(view,parent.sender)),
          el('span','',short(parent.text)||parent.attachments?.[0]?.name||'Attachment'));
        quote.append(text);bubble.append(quote);
      }
    }
    if (m.text) markdown(view, bubble, m.text);
    for (const file of m.attachments || []) bubble.append(own&&Screenshots.owns(file)?Screenshots.tile(file,null,images):attachment(view,file));
    col.append(bubble);
    if (!own && m.choices?.length) col.append(decisions(view,m,answers.get(m.id)));
    const tools = el('div','ac-message-tools');
    const status = delivery(view,m);
    const time = m.time ? new Date(m.time*1000) : null;
    const meta = [time?.toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'}),status].filter(Boolean).join(' · ');
    if (meta) {
      const stamp = el('span','ac-time',meta);
      stamp.title = [time?.toLocaleString(),status].filter(Boolean).join(' · ');
      if(own&&!view.ctx.preview)stamp.title=(m.targets||[]).map(id=>sender(view,id)+(m.acked?.includes(id)?' acknowledged this message':' has not acknowledged this message')).join('\n');
      tools.append(stamp);
    }
    if (!view.locked) tools.append(button('Reply','ac-icon',()=>setReply(view,m),'reply',15));
    if (m.text) tools.append(button('Copy message','ac-icon',()=>copy(view,m.text),'copy',15));
    col.append(tools); row.append(col); return row;
  }

  function drawThread(view, force = false) {
    const {thread, messages, draft} = view;
    const query = draft.query.trim().toLocaleLowerCase();
    const visible = query ? messages.filter(m=>{
      const fields = [sender(view,m.sender),m.text,m.action,m.choice,...(m.attachments||[]).map(f=>f.name),
        ...(m.choices||[]).map(c=>[c.label,c.details].join(' '))];
      return fields.join(' ').toLocaleLowerCase().includes(query);
    }) : messages;
    const subset = visible.slice(-view.limit);
    const answers = new Map(messages.filter(m=>m.sender===USER && m.reply != null && m.choice).map(m=>[m.reply,m]));
    const signature = JSON.stringify([view.locked, draft.sending, query, visible.length, view.identityKey, view.ctx.userName,view.ctx.profileKey,subset]);
    if (!force && signature === view.signature) return;
    const initial = !view.signature;
    const atEnd = initial || thread.scrollHeight - thread.scrollTop - thread.clientHeight < 30;
    const before = thread.scrollTop;
    const content = document.createDocumentFragment();
    view.signature = signature;
    view.rows = new Map();
    if (visible.length > subset.length) {
      content.append(button('Earlier messages ('+(visible.length - subset.length)+')','ac-earlier',()=>{
        const fromBottom = thread.scrollHeight - thread.scrollTop;
        view.limit += 100;
        drawThread(view,true);
        thread.scrollTop = thread.scrollHeight - fromBottom;
      }));
    }
    const images=Screenshots.reuse(thread);
    let previous = null;
    for (const m of subset) {
      const row = messageRow(view,m,answers,images,previous);
      previous = m;
      view.rows.set(m.id,row);
      content.append(row);
    }
    if (!subset.length) {
      const hint = query ? 'No matching messages' :
        view.ctx.agent ? 'No direct messages yet. See Activity for team conversations.' :
        view.active.length ? 'Ask the whole team, or choose who should respond.' : 'Waiting for an agent to join this session.';
      content.append(el('div','ac-empty',hint));
    }
    thread.replaceChildren(content);
    view.resultCount.textContent = query ? String(visible.length) : '';
    thread.scrollTop = atEnd ? thread.scrollHeight : before;
  }

  // Let Chromium lay out the text as part of its normal paint. Older engines
  // still need an explicit height for the auto-growing editor.
  const nativeSizing = CSS.supports('field-sizing', 'content');
  function changeHeight(view) {
    if(nativeSizing)return;
    const field = view.input;
    field.style.height = 'auto';
    field.style.height = Math.min(field.scrollHeight,100)+'px';
  }
  function drawExtras(view) {
    const {draft,extras} = view;
    extras.replaceChildren();
    if (draft.reply) {
      const reply = el('div','ac-draft-reply');
      reply.append(el('span','',excerpt(view,draft.reply)),button('Cancel reply','ac-icon',()=>setReply(view,null),'close'));
      extras.append(reply);
    }
    draft.attachments.forEach((file,i) => {
      extras.append(attachment(view,file,()=>{
        draft.attachments.splice(i,1); drawExtras(view);
      }));
    });
  }
  function recipients(view) {
    if (view.ctx.agent) return [view.ctx.agent.id];
    const active = view.active.map(a=>a.id);
    return view.draft.targets == null ? active : active.filter(id=>view.draft.targets.includes(id));
  }
  function composing(view,active){
    if(view.ctx.preview||view.locked)return;
    if(active&&Date.now()-(view.lastInput||0)<4000)return;
    if(!active&&!view.lastInput)return;
    view.lastInput=active?Date.now():0;
    call('composing',{session:view.ctx.snapshot.session,targets:active?recipients(view):[]}).catch(()=>{});
  }
  function drawAudience(view) {
    if (view.ctx.agent) { view.audience.hidden=true; return; }
    const targets = recipients(view);
    view.audience.hidden = false;
    view.audience.replaceChildren();
    const all = view.draft.targets == null;
    const label = all ? 'Entire swarm · '+targets.length :
      targets.length ? targets.map(id=>sender(view,id)).join(', ') : 'Select agents';
    const opener = button('Select recipients','ac-audience-toggle',()=>{
      view.choosing = !view.choosing; drawAudience(view);
    },'people',18);
    opener.append(el('span','',label),icon('down',16));
    opener.setAttribute('aria-expanded',String(!!view.choosing));
    view.audience.append(opener);
    if (!view.choosing) return;
    const menu = el('div','ac-audience-menu');
    const option = (name,checked,change) => {
      const row = el('label','ac-person');
      const check = el('input'); check.type='checkbox'; check.checked=checked;
      check.onchange = ()=>{ change(check.checked); drawAudience(view); };
      row.append(check,el('span','',name)); menu.append(row);
    };
    option('All active agents',all,checked=>{view.draft.targets = checked ? null : [];});
    view.active.forEach(a=>option(a.name,targets.includes(a.id),checked=>{
      view.draft.targets = checked ? unique([...targets,a.id]) : targets.filter(id=>id!==a.id);
    }));
    const actions = el('div','ac-audience-actions');
    const template = (label,text,agent) => {
      const btn = button(label,'ac-preset',()=>{
        if (agent) view.draft.targets=[agent.id];
        view.choosing=false; drawAudience(view);
        view.input.value = text + (view.input.value ? '\n'+view.input.value : '');
        view.input.dispatchEvent(new Event('input'));view.input.focus();
      });
      actions.append(btn); return btn;
    };
    template('Opinions','Please share individual suggestions and compare the trade-offs.');
    template('Collaborate','Please work together, agree how to divide this task and share your findings.');
    const lead = view.active.find(a=>/coordinator/i.test(a.role || '')) ||
      view.active.find(a=>String(a.creature).toLowerCase()==='astra');
    const summary = template('Summary','Please summarise the team’s progress, open decisions and next steps.',lead);
    summary.disabled = !lead;
    summary.title = lead ? 'Ask '+lead.name+' for a summary' : 'No active coordinator';
    menu.append(actions); view.audience.append(menu);
  }

  function paintComposer(view){
    const v=voiceSession?.view===view?voiceSession:null;
    const busy=view.draft.sending||!!view.draft.loading;
    const label=v?'Stop and keep draft':'Dictate a message on this PC';
    view.mic.title=label;
    view.mic.setAttribute('aria-label',label);
    view.mic.setAttribute('aria-pressed',String(!!v));
    view.mic.disabled=view.voiceStop.disabled=!!v?.stopping||busy;
    if(view.speech.hidden===!!v || !view.mic.firstChild) {
      view.mic.replaceChildren(icon(v?'stop':'microphone',22));
    }
    view.speech.hidden=!v;
    const status=!v?'':v.send?'Sending…':v.stopping?'Finishing…':v.ready?'Listening…':'Starting…';
    if(view.speechLabel.textContent!==status)view.speechLabel.textContent=status;
    view.submit.disabled=!!v?.stopping||busy;
    view.submit.title=v?'Stop dictation and send (Enter)':'Send message (Enter)';
    view.submit.setAttribute('aria-label',view.submit.title);
    view.input.readOnly=!!v?.send||view.draft.sending;
    view.clip.disabled=view.pasteButton.disabled=!!v||busy;
  }
  function stopVoice(){
    const v=voiceSession;
    if(!v)return;
    clearPreview(v);
    voiceSession=null;
    paintComposer(v.view);
    call('voice',{action:'cancel',token:v.token}).catch(()=>{});
  }
  // Windows can revise one phrase several times between display frames.
  // Show the first draft immediately and keep only its most recent revision.
  function clearPreview(v){
    if(v.frame!=null)cancelAnimationFrame(v.frame);
    v.frame=null;
    v.pending='';
  }
  function flushPreview(v){
    const words=v.pending;
    clearPreview(v);
    if(!words||v!==voiceSession)return;
    if(current!==v.view||v.view.locked||!v.view.root.isConnected){stopVoice();return}
    writeSpeech(v,words,false);
  }
  function previewSpeech(v,words){
    if(!v.range){writeSpeech(v,words,false);return}
    v.pending=words;
    if(v.frame==null)v.frame=requestAnimationFrame(()=>flushPreview(v));
  }
  function writeSpeech(v,words,final){
    const view=v.view, field=view.input;
    // Each hypothesis is the entire unfinished phrase. Replace only its range.
    // Keep the final transcript in the ordinary per-conversation draft.
    if(!v.range){
      v.range={start:field.selectionStart,end:field.selectionEnd,value:field.value};
    }
    const r=v.range;
    if(field.value!==r.value){view.draft.text=field.value;stopVoice();return}
    if(r.words===words){
      // A confirmation of the visible words only changes their finality.
      if(final)v.range=null;
      return;
    }
    r.words=words;
    const left=r.value.slice(0,r.start),right=r.value.slice(r.end);
    const chunk=(left&&!/\s$/.test(left)&&!/^\p{P}/u.test(words)?' ':'')+words;
    const space=right&&!/^[\s.,?!:;]/.test(right)?' ':'';
    if(left.length+chunk.length+space.length+right.length>field.maxLength){
      stopVoice();notify(view,'Message limit reached. Send or shorten the draft first.');return;
    }
    field.setRangeText(chunk+space,r.start,r.end,'end');
    if(space)field.setSelectionRange(r.start+chunk.length,r.start+chunk.length);
    r.end=r.start+chunk.length+space.length;r.value=field.value;
    if(final)v.range=null;
    v.heard=true;
    view.draft.text=r.value;
    changeHeight(view);
    // A large target scrolls to the end without synchronously measuring it.
    if(!right)field.scrollTop=Number.MAX_SAFE_INTEGER;
    composing(view,true);
  }
  function receiveVoice(token,event,text){
    const v=voiceSession;
    if(!v||v.token!==token)return;
    const view=v.view,field=view.input;
    if(current!==view||view.locked||!view.root.isConnected){stopVoice();return}
    if(v.failed&&event!=='END'&&event!=='CANCEL')return;
    if(event==='LEVEL'){view.wave.pushLevel(Number(text));return}
    if(event==='READY')v.ready=true;
    if(event==='PARTIAL'){
      if(text.trim())previewSpeech(v,text.trim());
      return;
    }
    if(event==='TEXT'||event==='REVIEW'){
      // A final phrase supersedes all unseen revisions, even during Stop.
      if(text.trim()){
        clearPreview(v);
        writeSpeech(v,text.trim(),true);
      }else if(event==='REVIEW')flushPreview(v);
      if(v!==voiceSession||event!=='REVIEW')return;
      v.review=true;
      draftWarning(view.draft,'Windows was unsure of some words. Check the draft before sending.');
    }
    if(event==='END'||event==='CANCEL'||event==='ERROR'){
      // Preserve the newest unconfirmed words for review on interruption.
      flushPreview(v);
      if(v!==voiceSession)return;
    }
    if(event==='ERROR'){
      v.failed=true;
      draftWarning(view.draft,text+' Your draft is safe. You can also use Win + H.');
    }
    if(event==='END'||event==='CANCEL'){
      voiceSession=null;
      paintComposer(view);
      if(event==='CANCEL'){
        if(v.send&&!v.failed)draftWarning(view.draft,'Dictation was interrupted. Your message is still here.');
        return;
      }
      if(v.range&&!v.failed&&!v.review){
        draftWarning(view.draft,'The last words were not confirmed. Check the draft before sending.');
        return;
      }
      if(!v.heard&&!v.failed&&!v.review&&!v.send)notify(view,'No speech picked up. Try again or type your message.');
      if(v.stopping)field.focus();
      // Only a deliberate Send may post, and only to the original audience.
      if(v.send&&!v.failed&&!v.review){
        if(v.send!==audienceKey(view)){
          notify(view,'Recipients or reply changed. Review the draft and send again.');return;
        }
        submit(view);
      }
      return;
    }
    paintComposer(view);
  }
  function audienceKey(view){
    return JSON.stringify([view.key,[...recipients(view)].sort(),view.draft.reply?.id,
                           view.draft.attachments.map(a=>a.path)]);
  }
  async function finishVoice(v,send){
    if(!v||v.stopping)return;
    v.stopping=true;
    if(send)v.send=audienceKey(v.view);
    paintComposer(v.view);
    try{await call('voice',{action:'stop',token:v.token})}
    catch(err){if(v===voiceSession){stopVoice();notify(v.view,err.message)}}
  }
  async function toggleVoice(view,e){
    if(!e.isTrusted||current!==view||view.locked||view.ctx.preview||view.draft.sending||view.draft.loading)return;
    if(voiceSession&&voiceSession.view!==view)stopVoice();
    if(voiceSession)return finishVoice(voiceSession,false);
    draftWarning(view.draft);
    view.wave.reset();
    const v=voiceSession={token:String(++voiceNumber),view};
    view.input.focus();paintComposer(view);
    try{await call('voice',{action:'start',token:v.token})}
    catch(err){if(v===voiceSession){stopVoice();notify(view,err.message)}}
  }
  async function submit(view, decision) {
    if(voiceSession){
      if(voiceSession.view!==view||decision){notify(view,'Finish dictation before selecting a reply.');return}
      if(!view.draft.loading&&!view.locked&&!view.draft.sending)return finishVoice(voiceSession,true);
      return;
    }
    const {draft,ctx} = view;
    if (draft.sending || view.locked || draft.loading) return;
    const data = decision || {text:view.input.value.trim(), targets:recipients(view), attachments:[...draft.attachments]};
    if (!data.text && !data.attachments.length) { view.input.focus(); return; }
    if (!data.targets.length) { notify(view,'Choose at least one connected agent.'); return; }
    if (!decision && draft.reply) data.reply=draft.reply.id;
    const submittedText=view.input.value;
    draftWarning(draft);
    draft.sending=true;
    paintComposer(view);
    try {
      const result = await ctx.send({...data,session:ctx.snapshot.session,group:!ctx.agent});
      if (result?.error || result === false) throw new Error(result?.error || 'Could not queue this message.');
      if (!decision) {
        // A reply, template or file chosen while the send was in flight belongs
        // to the next message. Only consume what the host actually accepted.
        const active=visibleDraft(draft);
        if(draft.text===submittedText){
          draft.text='';
          if(active){
            active.input.value='';
            changeHeight(active);
            composing(active,false);
          }
        }
        if(draft.reply?.id===data.reply)draft.reply=null;
        draft.attachments=draft.attachments.filter(file=>!data.attachments.includes(file));
        if(active)drawExtras(active);
      }
      if (view === visibleDraft(draft)) {
        if (draft.query) toggleSearch(false);
        view.thread.scrollTop = view.thread.scrollHeight;
        view.input.focus();
      }
    } catch(e) { draftWarning(draft,e.message || String(e)); }
    finally {
      draft.sending=false;
      const active=visibleDraft(draft);
      if(active){paintComposer(active);drawThread(active)}
    }
  }
  function toggleSearch(open = true) {
    const view = current;
    if (!view?.root.isConnected) return;
    view.searchBar.hidden = !open;
    if (open) { view.searchInput.focus(); view.searchInput.select(); }
    else {
      view.draft.query=''; view.searchInput.value='';
      drawThread(view); view.input.focus();
    }
  }
  function createView(container,key,ctx) {
    if (!drafts.has(key)) drafts.set(key,{text:'',attachments:[],reply:null,targets:null,query:'',sending:false});
    const draft = drafts.get(key);
    const view = {ctx,key,draft,limit:100};
    const root = view.root = el('section',ctx.preview ? 'ac-chat' : 'ac-chat ac-live');
    const stack = el('div','ac-stack');
    view.audience = el('div','ac-audience');
    const search = view.searchBar = el('div','ac-search');
    const searchInput = view.searchInput = el('input');
    searchInput.type='search'; searchInput.placeholder='Find in conversation';
    searchInput.setAttribute('aria-label','Find in conversation');
    searchInput.value = draft.query;
    searchInput.oninput = () => { draft.query=searchInput.value; view.limit=100; drawThread(view); };
    searchInput.onkeydown = event => { if (event.key==='Escape') {event.stopPropagation(); toggleSearch(false);} };
    view.resultCount = el('span','ac-count');
    search.append(icon('search'),searchInput,view.resultCount,button('Close search','ac-icon',()=>toggleSearch(false),'close'));
    search.hidden = !draft.query;
    view.thread = el('div','ac-thread');
    view.thread.setAttribute('role','log');
    view.thread.setAttribute('aria-label','Messages');
    view.thread.tabIndex=0;
    stack.append(view.audience,search,view.thread);
    view.notice = el('div','ac-notice');
    const editor = view.editor = el('div','ac-editor');
    view.extras = el('div','ac-extras');
    const composer = el('div','ac-composer');
    view.clip = button('Attach a local file','ac-clip',async () => {
      if (draft.loading||draft.attachments.length>=8) { notify(view,'Finish pasting first. Up to eight files can be attached.'); return; }
      draft.loading=1;
      paintComposer(view);
      try {
        const file = await view.ctx.pickFile();
        if (!file) return;
        if (file.error) throw new Error(file.error);
        if (!draft.attachments.some(x=>x.path===file.path)) draft.attachments.push(file);
      } catch(e) { draftWarning(draft,e.message || String(e)); }
      finally {
        draft.loading=0;
        const active=visibleDraft(draft);
        if(active){drawExtras(active);paintComposer(active)}
        if(active===view)view.input.focus();
      }
    },'clip',25);
    const field = view.input = el('textarea','ac-input');
    field.rows=1; field.maxLength=64000; field.spellcheck=true;
    field.value = draft.text;
    const paste=Screenshots.enable(field,draft,()=>{
      const v=visibleDraft(draft);
      if(!v)return;
      if(draft.attachments.length&&!draft.loading)composing(v,true);
      drawExtras(v);paintComposer(v);
      if(draft.loading)v.extras.append(el('small','','Preparing paste…'));
      v.extras.scrollTop=v.extras.scrollHeight;
    },message=>draftWarning(draft,message));
    field.oninput = () => {
      // A manual correction wins over any late Windows hypothesis.
      if(voiceSession?.view===view)stopVoice();
      draftWarning(draft);
      draft.text=field.value;changeHeight(view);composing(view,!!draft.text.trim()); };
    field.onkeydown = e => {
      if (e.isComposing) return;
      if (e.key==='Enter' && !e.shiftKey) { e.preventDefault(); submit(view); }
      else if (e.key==='Escape' && draft.reply) { e.stopPropagation();setReply(view,null); }
    };
    view.submit = button('Send message (Enter)','ac-send',()=>submit(view),'send',24);
    view.pasteButton=button('Paste screenshot (Ctrl+V)','ac-clip ac-paste',()=>{field.focus();paste()},'paste',23);
    view.mic=button('Dictate a message on this PC','ac-clip ac-mic',e=>toggleVoice(view,e),'microphone',22);
    view.mic.hidden=!!ctx.preview;
    view.speech=el('div','ac-dictating');view.speech.hidden=true;
    view.speech.setAttribute('role','status');
    view.speechLabel=el('span');
    view.draftAlert=el('div','ac-voice-error',draft.warning);view.draftAlert.hidden=!draft.warning;
    view.draftAlert.setAttribute('role','alert');
    view.voiceStop=button('Stop','ac-stop',e=>toggleVoice(view,e));
    view.wave=VoiceWave.create();
    view.voiceStop.title='Stop and keep draft';
    view.speech.append(view.speechLabel,view.wave,view.voiceStop);
    composer.append(view.clip,view.pasteButton,field,view.mic,view.submit);
    view.typing=el('div','ac-typing');view.typing.setAttribute('role','status');
    editor.append(view.extras,view.speech,view.draftAlert,composer); root.append(stack,view.typing,view.notice,editor);
    container.replaceChildren(root);
    return view;
  }
  function messagesFor(snapshot, agent) {
    return Conversations.forSnapshot(snapshot).messagesFor(agent);
  }
  function render(container,ctx) {
    const {snapshot,agent,preview} = ctx;
    const key = JSON.stringify([!!preview,snapshot.session,agent?.id || '@swarm',Conversations.forSnapshot(snapshot).scope(agent)]);
    let view=current;
    const fresh = !view || key!==view.key || view.root.parentNode!==container;
    if (fresh) {stopVoice();current=view=createView(container,key,ctx)}
    view.ctx=ctx;
    const agents=snapshot.agents || [];
    view.agents = new Map(agents.map(a=>[a.id,a]));
    view.active = agents.filter(a=>!['disconnected','failed','completed'].includes(a.status));
    const identity = JSON.stringify(agents.map(a=>[a.id,a.name,a.status,a.mood,a.creature,a.custom,a.task,a.activity,a.reason,a.need]));
    const archived = (snapshot.sessions||[]).find(s=>s.id===snapshot.session)?.archived;
    view.locked = !!archived;
    if(view.locked)stopVoice();
    view.editor.hidden=view.locked;
    view.notice.textContent = archived ? 'Archived session · Read only' : view.locked ? 'This assignment has ended.' :
      ['completed','failed','disconnected'].includes(agent?.status) ? 'This worker has left. Your message will wait here in case they return.' :
      agent?.status==='paused' ? 'Paused. Replies depend on the agent checking its inbox.' : '';
    view.input.placeholder='Message '+(agent?.name || 'entire swarm')+'…';
    view.input.setAttribute('aria-label',view.input.placeholder);
    view.clip.hidden=!ctx.pickFile;
    paintComposer(view);
    if (identity!==view.identityKey) drawAudience(view);
    view.identityKey=identity;
    view.messages = messagesFor(snapshot,agent);
    view.byId = new Map(view.messages.map(m=>[m.id,m]));
    const composing=()=>{
      if(!view.root.isConnected)return;
      const now=Date.now()/1000;
      const writers=view.active.filter(a=>{
        const m=view.byId.get(a.typing_reply);
        return m?.sender===USER&&m.targets.includes(a.id)&&a.typing_until>now&&!!m.group===!agent;
      });
      view.typing.textContent=writers.length?writers.map(a=>a.name).join(', ')+(writers.length===1?' is typing…':' are typing…'):'';
      if(writers.length)view.typingExpiry=setTimeout(composing,Math.max(20,(Math.min(...writers.map(a=>a.typing_until))-now)*1000+5));
    };
    clearTimeout(view.typingExpiry);composing();
    if (fresh) { drawExtras(view); changeHeight(view); }
    drawThread(view);
  }
  window.Chat = {
    voice:receiveVoice,stopVoice,messagesFor,
    render,
    search:()=>toggleSearch(),
    focus:()=>current?.input.focus(),
    target(ids) {
      if (!current || current.ctx.agent) return;
      current.draft.targets=ids==null ? null : unique(ids);
      drawAudience(current); current.input.focus();
    }
  };
})();
