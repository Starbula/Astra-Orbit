/* Deliberate, one-shot interactions. Display reactions never change an agent report. */
window.Gestures=(()=>{
  'use strict';
  const heart='M12 20.7 3.8 13A5.75 5.75 0 0 1 12 5 5.75 5.75 0 0 1 20.2 13Z';
  const playEffects=new Map();
  for(const painter of [StarPlay,StarToys,StarNature]){
    for(const kind of Object.keys(painter.options))playEffects.set(kind,painter);
  }
  const options={
    ...StarPlay.options,
    ...StarToys.options,
    ...StarNature.options,
    pat:['Gentle pat','grateful','M3 16Q12 8 21 16M4 19Q12 13 20 19M6 4l2 4M12 2v5M18 4l-2 4'],
    highfive:['High five','triumphant','M6 13V6a1.4 1.4 0 0 1 3 0v5-7a1.4 1.4 0 0 1 3 0v7-8a1.4 1.4 0 0 1 3 0v8-5a1.4 1.4 0 0 1 3 0v10a6 6 0 0 1-10 4L2 13q-1-3 2-2Z'],
    dust:['Stardust','awestruck','M10 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM19 2v6m-3-3h6m-3 12v4m-2-2h4'],
    hug:['Hug','affectionate',heart],
    zap:['Static zap','annoyed','M14 2 4 14h7l-1 8L20 9h-7Z'],
    tickle:['Tickle','giggly','M3 21 16 8M7 17Q4 10 13 4Q21 0 21 4Q21 13 10 17ZM12 13l7-1'],
    spin:['Spin','playful','M3 10a9 9 0 1 1 0 4m0-9v5h5m5 2a2 2 0 1 1-2-2'],
    bounce:['Bounce','excited','M12 4v9M8 8l4-4 4 4M4 19q8 4 16 0M9 15h6'],
    boop:['Boop','surprised','M12 4a8 8 0 1 0 8 8M12 9a3 3 0 1 0 3 3M12 12l9-9M17 3h4v4'],
    crown:['Crown','proud','M3 6l5 5 4-7 4 7 5-5-2 11H5ZM6 20h12'],
    flower:['Flower','bashful','M12 9C5-4 1 12 9 12c-13 5 3 13 3 3 5 13 13-3 3-3 13-6-3-13-3-3ZM12 10a2 2 0 1 0 .1 4A2 2 0 0 0 12 10Z'],
    aurora:['Aurora','inspired','M2 9C7-8 17 21 22 4M2 14C7-3 17 26 22 9M2 19C7 2 17 31 22 14'],
    meteor:['Meteors','astonished','M3 15 15 3M9 15l12-12M9 21l12-12M4 17a2 2 0 1 0 .1 4A2 2 0 0 0 4 17Z'],
    bubbles:['Bubbles','amused','M8 8a6 6 0 1 0 .1 12A6 6 0 0 0 8 8ZM17 2a4 4 0 1 0 .1 8A4 4 0 0 0 17 2ZM16 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
    moon:['Moonlight','dreamy','M12 3a9 9 0 1 0 9 10Q11 15 12 3ZM19 3v6m-3-3h6'],
    cheer:['Cheer','joyful','M3 21 7 8l9 9ZM6 14l4 4M12 9q4-1 3-6M17 12q2-3 5-2M19 4h3m-1.5-1.5v3M6 3v1M20 17l1 1'],
    blanket:['Tuck in','sleepy','M3 18V6q0-3 4-3h10q4 0 4 3v12q0 2-2 2H5q-2 0-2-2ZM3 9h18M8 13l3 3 5-4'],
    cocoa:['Cocoa','content','M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M8 6q-2-2 0-4M13 6q-2-2 0-4'],
    medal:['Medal','proud','M12 9a6.5 6.5 0 1 0 .1 13A6.5 6.5 0 0 0 12 9ZM8 10 3 2h6l4 7M16 10l5-8h-6l-3 5M12 13v5m-2 0h4m-4-4 2-1'],
    wish:['Make a wish','hopeful','M16 2l1.7 4.3L22 8l-4.3 1.7L16 14l-1.7-4.3L10 8l4.3-1.7ZM10 13l-7 7M7 11l-4 4m10 1-4 5'],
    splash:['Splash','surprised','M12 3Q6 12 6 15a6 6 0 0 0 12 0q0-3-6-12ZM9 15q0 2 2 3M3 6l1 3M21 5l-2 4'],
    storm:['Storm','nervous','M7 15H6a4 4 0 0 1 0-8 6 6 0 0 1 11.6 1A3.6 3.6 0 1 1 18 15h-1M13 11l-4 6h5l-3 5'],
    freeze:['Freeze','uneasy','M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l3-2-1-4m14 6-3-2 1-4M4 13l3 2-1 4m14-6-3 2 1 4'],
    boo:['Boo!','startled','M4 21V10a8 8 0 0 1 16 0v11l-4-3-4 3-4-3ZM9 10v2m6-2v2'],
    gust:['Gust','confused','M2 8h10a3 3 0 1 0-3-3M3 12h16a2.5 2.5 0 1 0-2-4M5 16h8a3 3 0 1 1-3 3'],
    flick:['Flick','frustrated','M3 18q7-3 10-11M7 6l7-1 1 7M5 22q7-2 10-7m4-8 2-2m-2 6h3M14 2v1'],
    poke:['Eye poke','startled','M2 11Q12 0 22 11Q12 22 2 11ZM12 8a3 3 0 1 0 .1 6A3 3 0 0 0 12 8ZM22 21l-8-8m1 4-1-4 4 1']
  };
  const svg=d=>'<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
  let box,button,tray,slice,title,tip,armed=null,target=null,scope='';
  function close(){
    if(!box)return;
    armed=target=null;
    box.hidden=true;
    button.setAttribute('aria-expanded','false');
  }
  const groups=[
    ['positive', 'Positive', 'One positive gesture can raise rapport by 1 each day.'],
    ['play', 'Play', 'Just for fun. These gestures leave rapport unchanged.'],
    ['magic', 'Magic', 'These nine effects are just for fun. Rapport stays the same.'],
    ['toys', 'Toys', 'Play with a toy. Only the expression changes.'],
    ['nature', 'Nature', 'Bring a little nature into orbit. Rapport stays the same.'],
    ['negative', 'Negative', 'One negative gesture can lower rapport by 1 each day.']
  ];
  function category(kind){
    if(StarPlay.has(kind))return 'magic';
    if(StarNature.has(kind))return 'nature';
    if(StarToys.has(kind))return 'toys';
    const direction=delta(kind);
    return direction===1?'positive':direction===-1?'negative':'play';
  }
  // These local effects never call choose(), which handles deliberate input.
  // Each temperament has a favourite category and a handful of favourite items.
  const favourites={
    homebody:['nature','play','nature','toys','magic','nature','toys','play'],
    observer:['nature','magic','nature','play','nature','toys','magic','nature'],
    explorer:['magic','nature','magic','play','nature','magic','toys','nature'],
    playful:['toys','play','magic','toys','play','toys','nature','play'],
    patrol:['toys','magic','toys','play','toys','nature','toys','magic']
  };
  const pools={
    toys:Object.keys(StarToys.options),magic:Object.keys(StarPlay.options),
    nature:Object.keys(StarNature.options),play:['bubbles','dust','spin','bounce','moon','meteor','aurora','flower']
  };
  const specials={
    homebody:['teddy','duck','sprout','snail','koi','moon','flower','fireflies'],
    observer:['owl','bird','ladybird','jellyfish','butterfly','kite','marbles','moon'],
    explorer:['kite','glider','rainbow','meteor','aurora','racer','bee','crab'],
    playful:['yoyo','jack','drum','hoops','juggle','bounce','spin','frog'],
    patrol:['train','blocks','robot','top','marbles','pinwheel','dust','owl']
  };
  function pickSolo(style,seed,turn){
    if(!Object.hasOwn(favourites,style))return null;
    const cycle=favourites[style],index=turn%cycle.length;
    const group=cycle[index];
    const groupTurn=Math.floor(turn/cycle.length)*cycle.filter(k=>k===group).length+
      cycle.slice(0,index).filter(k=>k===group).length;
    const choices=pools[group].filter(kind=>options[kind]&&delta(kind)===0);
    const preferred=choices.filter(kind=>specials[style].includes(kind));
    const rest=choices.filter(kind=>!preferred.includes(kind));
    if(!choices.length)return null;
    const rotate=list=>list.length?list.slice(seed%list.length).concat(list.slice(0,seed%list.length)):[];
    const order=[...rotate(preferred),...rotate(rest)];
    const kind=order[groupTurn%order.length];
    return {kind,mood:options[kind][1],category:group};
  }
  function showGroup(key){
    const [,,description]=groups.find(group=>group[0]===key);
    box.dataset.group=key;
    for(const tab of tray.querySelectorAll('nav button'))
      tab.setAttribute('aria-pressed',String(tab.dataset.category===key));
    for(const item of tray.querySelectorAll('[data-gesture]'))
      item.hidden=category(item.dataset.gesture)!==key;
    tip.textContent=preview?'Preview only. Rapport stays the same.':
      prefs.rapportEnabled===false?'Rapport is paused. Reactions are visual only.':description;
  }
  function open(id=null,more=null){
    close();
    if(button.hidden)return;
    target=id;
    $('#toast').hidden=true;
    const actions=$('#starActions');
    actions.hidden=!more;
    actions.onclick=()=>{close();more?.()};
    title.textContent=id?'Interact with '+agent(id).name:'Star gestures';
    showGroup(box.dataset.group||'positive');
    button.setAttribute('aria-expanded','true');
    box.hidden=false;tray.hidden=false;slice.hidden=true;
  }
  function mount(){
    $('#camera').insertAdjacentHTML('afterbegin','<button type="button" id="gestureToggle" title="Interact with a star" aria-label="Interact with a star" aria-expanded="false" aria-controls="gestures">'+svg(heart)+'</button><b id="gestureRule"></b>');
    $('#sky').insertAdjacentHTML('beforeend','<aside id="gestures" hidden aria-label="Star gestures"><button type="button" id="hideGestures" title="Close" aria-label="Close gestures">'+svg('M6 6l12 12M6 18 18 6')+'</button><section><strong></strong><button type="button" id="starActions" hidden>More options</button><nav aria-label="Reaction groups"></nav><div></div><small></small></section><span role="status" hidden></span></aside>');
    box=$('#gestures');button=$('#gestureToggle');tray=$('#gestures section');slice=$('#gestures > span');
    title=$('#gestures strong');tip=$('#gestures small');
    button.onclick=()=>box.hidden?open():close();
    $('#hideGestures').onclick=close;
    for(const [key,label] of groups){
      const tab=document.createElement('button');
      tab.type='button';
      tab.dataset.category=key;
      tab.textContent=label+' '+Object.keys(options).filter(kind=>category(kind)===key).length;
      tab.onclick=()=>showGroup(key);
      tray.querySelector('nav').append(tab);
    }
    for(const kind of Object.keys(options)){
      const [label,,path]=options[kind];
      const b=document.createElement('button');b.type='button';b.dataset.gesture=kind;
      const value=delta(kind);
      b.innerHTML=svg(path)+'<span>'+label+'</span>'+(value?'<em>'+(value>0?'+':'−')+'</em>':'');
      b.title=label+(value>0?' · Builds rapport':value<0?' · Lowers rapport':' · Just for fun');
      if(kind==='pat')b.title+=' · You can also stroke the top of a star back and forth for a visual pat.';
      b.setAttribute('aria-label',b.title);
      b.onclick=()=>{
        armed=kind;
        if(target){choose(target);return}
        tray.hidden=true;
        slice.hidden=false;
        slice.textContent=label+' · Tap a star';
      };
      $('#gestures section div').append(b);
    }
    document.addEventListener('pointerdown',e=>{
      if(!box.hidden&&!e.target.closest('#gestures,#gestureToggle')&&!(armed&&e.target===$('#universe')))close();
    },true);
    addEventListener('keydown',e=>{
      if(!box.hidden&&e.key==='Escape'){close();e.preventDefault();e.stopImmediatePropagation();button.focus()}
    },true);
    addEventListener('blur',close);
  }
  function sync(count){
    if(!button)return;
    const key=JSON.stringify([state.session,preview]);
    button.hidden=$('#gestureRule').hidden=!count||!!session()?.archived;
    if(button.hidden||scope!==key||(target&&(!agent(target)||ended(agent(target)))))close();
    scope=key;
  }
  function delta(kind){
    return bootInfo.gestureEffects[kind]??0;
  }
  function choose(id){
    if(!armed)return false;
    const kind=armed,a=agent(id),sessionKey=scope;
    close();
    if(!a||ended(a)||button.hidden){toast('Choose a connected star.');return true}
    const [label,mood]=options[kind];
    Cosmos.gesture(id,kind,mood,delta(kind)===0?7:3);
    if(preview||!delta(kind)){
      toast(a.name+' · '+label+(preview?' in preview':''));return true;
    }
    change('gesture',{id,gesture:kind}).then(result=>{
      if(scope!==sessionKey||!box.hidden)return;
      const effect=result.paused?'Rapport paused':result.counted?(delta(kind)<0?'Rapport −1':'Rapport +1'):'No further change today';
      toast(a.name+' · '+label+' · '+effect);
    }).catch(err=>toast(err.message));
    return true;
  }
  // A pass over a star en route to its chat is not a pat. Look for two
  // direction changes across the crown without a click or drag. Only the
  // menu makes an explicit, persistent change to rapport.
  let stroke=null;
  function strokeHead(s,point,time,buttons){
    if(!s||!box?.hidden||buttons||s.gesture||!s.visible||ended(s.a)||s.a.attention){
      stroke=null;return;
    }
    const {x,y,r}=s.screen;
    const dx=(point.x-x)/r,dy=(point.y-y)/r;
    if(Math.abs(dx)>.94||dy>-.06||dy< -1.28){stroke=null;return}
    if(stroke?.star!==s||time-stroke.at>1.6){
      stroke={star:s,at:time,edge:dx,dir:0,turns:0};return;
    }
    const dir=Math.sign(dx-stroke.edge);
    if(dir===stroke.dir){stroke.edge=dx;return}
    if(Math.abs(dx-stroke.edge)<.48)return;
    if(stroke.dir)stroke.turns++;
    stroke.dir=dir;stroke.edge=dx;
    if(stroke.turns>=2){
      stroke=null;
      Cosmos.gesture(s.id,'pat','grateful');
    }
  }

  const mitten=new Path2D('M19 -5Q10 -15 -8 -12L-22 -9Q-26 -6 -20 -4L-8 -5L-22 -2Q-27 2 -20 3L-5 2Q-13 9 -8 10Q-4 11 4 6L19 6Z');
  function patHand(c,r,u){
    const tap=Math.sin(3*Math.PI*u)**2;
    const k=Math.max(.65,r/57);
    c.save();
    c.translate(r*(.17+.06*Math.cos(3*Math.PI*u)),-r*(1.49-.49*tap));
    c.scale(k,k);c.rotate(.13-.16*tap);
    c.fillStyle='#fff1f9';c.strokeStyle='#8c5bbd';c.lineWidth=1.8;
    c.fill(mitten);c.stroke(mitten);
    c.fillStyle='#bd8bfc';c.beginPath();c.roundRect(13,-10,10,20,4);c.fill();c.stroke();
    c.restore();
  }

  function paint(c,s,t,opt,effect=s.gesture){
    if(!effect)return;
    const {start,kind,duration=3}=effect;
    const u=Math.max(0,(t-start)/duration);
    if(u>=1){if(effect===s.gesture)s.gesture=null;return}
    if(opt.reduced||opt.intensity===0)return;
    const {x,y,r}=s.screen;
    c.save();c.translate(x,y);
    c.globalAlpha*=Math.min(1,u*12,(1-u)*4);
    c.lineCap='round';c.lineWidth=Math.max(1.4,r*.045);
    c.shadowBlur=8;c.shadowColor=s.color;
    const pi=Math.PI;
    const painter=playEffects.get(kind);
    if(painter){
      painter.paint(c,kind,r,u,s.color);
    }else if(StarReactions.has(kind)){
      StarReactions.paint(c,kind,r,u,s.color);
    }else if(['crown','flower','aurora','meteor','bubbles','moon'].includes(kind)){
      StarMagic.paint(c,kind,r,u,s.color);
    }else if(kind==='hug'){
      c.strokeStyle='#ffb2da';c.lineWidth=Math.max(2,r*.11);
      const inner=1.06-.89*Math.sin(pi*u);
      for(const sign of [-1,1]){
        c.save();c.scale(sign,1);c.beginPath();c.moveTo(r,-r*.18);
        c.bezierCurveTo(1.64*r,r*.58,1.13*r,1.11*r,inner*r,.73*r);c.stroke();c.restore();
      }
    }else if(kind==='zap'){
      c.strokeStyle='#ffe497';
      for(const sign of [-1,1]){
        c.save();c.scale(sign,1);c.translate(r*1.03,0);c.rotate(.16*Math.sin(13*u));
        c.beginPath();c.moveTo(.53*r,-r);c.lineTo(.04*r,-r*.12);c.lineTo(.55*r,-.28*r);c.lineTo(.12*r,.44*r);c.stroke();c.restore();
      }
    }else if(kind==='tickle'){
      c.strokeStyle='#ffe1ab';
      for(const sign of [-1,1])for(let i=1;i<=3;i++){
        const j=sign*(1+i*.17)*r;
        c.beginPath();c.moveTo(j,-.12*r);
        c.quadraticCurveTo(j+.18*r*Math.sin(22*u+i),.15*r,j,.44*r);c.stroke();
      }
    }else if(kind==='boop'){
      c.strokeStyle='#cefbfb';const prog=(u*2)%1;
      c.globalAlpha*=1-prog;c.beginPath();c.arc(0,0,r*(.11+.8*prog),0,pi*2);c.stroke();
    }else if(kind==='bounce'){
      c.strokeStyle='#aef6ff';c.beginPath();c.ellipse(0,1.08*r,r*(.61+.18*Math.cos(u*6*pi)),r*.09,0,0,2*pi);c.stroke();
    }else if(kind==='spin'){
      for(let i=0;i<10;i++){
        const a=2*pi*(u*1.9-i*.03);
        StellarArt.spark(c,Math.cos(a)*1.3*r,Math.sin(a)*1.3*r,r*(.16-.012*i),s.color);
      }
    }else if(kind==='pat'){
      patHand(c,r,u);
      const size=Math.max(12,r*.39);
      c.fillStyle='#ffb8e2';
      for(let i=0;i<3;i++){
        const p=Math.max(0,(u-i*.13)*1.35);
        if(!p||p>1)continue;
        c.save();c.globalAlpha*=Math.sin(Math.PI*p);
        c.translate((i-1)*r*.52,-r*(1+p*.91));
        c.rotate((i-1)*.25);c.scale(size/24,size/24);c.translate(-12,-12);
        c.fill(new Path2D(heart));c.restore();
      }
    }else if(kind==='poke'){
      c.translate(-r*.36,-r*.1);c.strokeStyle='#ffd594';
      for(let i=0;i<3;i++){
        c.rotate(.57);c.beginPath();c.moveTo(-r*(.28+u*.45),0);c.lineTo(-r*(.58+u*.56),0);c.stroke();
      }
    }else if(kind==='highfive'){
      c.translate(r*.99,-r*.84);c.strokeStyle='#fff1b2';
      const k=Math.min(1,u*3);
      for(let i=0;i<10;i++){
        c.rotate(Math.PI/5);c.beginPath();c.moveTo(r*(.17+.38*k),0);c.lineTo(r*(.32+.56*k),0);c.stroke();
      }
      StellarArt.spark(c,0,0,r*(.4-.26*u),'#fffacd');
    }else{
      for(let i=0;i<24;i++){
        const f=(i*.613+u)%1,a=i*2.4+u*.49;
        StellarArt.spark(c,Math.cos(a)*r*(1.1+.42*f),r*(f*2.8-1.6),(.042+.063*Math.sin(f*Math.PI))*r,i%2?s.color:'#fff9ce');
      }
    }
    c.restore();
  }
  return {mount,open,choose,sync,paint,strokeHead,pickSolo};
})();