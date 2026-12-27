(()=>{
const cv=document.createElement('canvas'), W=cv.width=1120,H=cv.height=630,c=cv.getContext('2d',{alpha:false,willReadFrequently:true});
const art=StellarArt,dims={w:W,h:H,ui:1.2},opt={...prefs,quality:'high',intensity:1,zoomUI:1,expressions:true,speed:1,reduced:false,particles:.7};
const pool=[['Astra','astra'],['Verification','sage'],];
const stars=pool.map(([name,creature],i)=>{
 const a={id:i?'sample665':'sample0',name,creature,mood:'focused',status:'working',energy:'natural',board:'test',started:10};
 const s=art.create(a,0);s.visible=true;s.chatAt=-10;return s;
});
const bg=new Image();bg.src='assets/nebula.png';window.demoSky=bg;
const rand=art.random(376);
const dots=Array.from({length:260},()=>[rand()*W,rand()*H,.4+rand()*1.5,rand()*6]);
function place(t){stars.forEach((s,i)=>s.screen={x:280+560*i+4*Math.sin(t*.9+i),y:328+9*Math.cos(t+i),r:86})}

 const [a,b]=stars,E=Exploration,D=Departures;
 const entries=[.85,.001,.001,.74,.22,.9,.6];let visits=StarVisits.create(()=>entries.shift()??.4);
 const snap={session:'closeup',events:[],messages:[]};
 E.sync(stars.map(s=>s.a),[],0,snap);
 let clock=0,talking=false,woke=false,departed=false,napFrames=0,maxWalk=0;
 const words=new Set(),draw=c.fillText.bind(c);
 c.fillText=(txt,...args)=>{if(/^[01]{6}[?!]?$/.test(txt))words.add(txt);draw(txt,...args)};
 function roam(until,time){
    while(clock<=until+.0001){
      place(time);
      E.frame(stars,clock,dims,opt,{leader:a,selected:clock<20.7||clock>22?a.id:null});
      clock+=.025;
    }
    place(time);
    const off=E.takeOffset(b);
    b.screen.x+=off.x;b.screen.y+=off.y;
    maxWalk=Math.max(maxWalk,Math.hypot(off.x,off.y));
 }
 const times=[0,11.2,20.7,24.1,26.3];
 const titles=['Wandering','Talking in binary','A short nap','Waking up','Drifting away'];
 const subtitles=['Verification chooses a path within range of home.','Watch the stars take turns and react to each other.','Verification is still connected while resting.','A work update wakes Verification.','Verification goes offline. Astra stays connected.'];
 const text=(txt,x,y,size,color,weight=600,align='left')=>{c.font=weight+' '+size+'px "Segoe UI",sans-serif';c.textAlign=align;c.fillStyle=color;c.fillText(txt,x,y)};
 const render=time=>{
   const n=times.findLastIndex(t=>t<=time+.001),t=time-times[n];
   place(time);
   if(n===0)roam(10.05+t,time);
   if(n===1){
      if(!talking){
         roam(21.3,time);
         for(let j=0;j<42;j++)visits.frame(stars,j,dims,opt,false);
         talking=true;
      }
      visits.frame(stars,42+ageNow,dims,opt,false);
   }
   if(n===2||n===3){
      visits.frame(stars,51.5,dims,opt,false);
      const age=32.9+time-20.7;
      if(!woke&&n===3){
         snap.events.push({id:1,type:'progress',agent:b.id});
         E.sync(stars.map(s=>s.a),[],age,snap);woke=true;
      }
      roam(age,time);
   }
   if(n===4){
      if(!departed){b.visible=false;D.prepare(b,0,opt);departed=true}
      D.project(b,t,dims);
   }
 c.globalAlpha=1;c.fillStyle='#080616';c.fillRect(0,0,W,H);
 c.globalAlpha=.43;c.drawImage(bg,0,0,W,H);c.globalAlpha=1;
 const wash=c.createLinearGradient(0,0,0,H);
 wash.addColorStop(0,'#09071bee');wash.addColorStop(.4,'#0f082647');wash.addColorStop(.66,'#070b1b77');wash.addColorStop(1,'#06081af0');
 c.fillStyle=wash;c.fillRect(0,0,W,H);
 for(const [x,y,r,p] of dots){
  c.globalAlpha=.38+.21*Math.sin(p+time);c.fillStyle='#e6dcff';c.fillRect(x,y,r,r);
 }
 c.globalAlpha=1;

 const laugh=false;
 text('ASTRA     /     ORBIT 1.6.2',40,46,17,'#d4bfff',700);
 text('TWO TEST STARS     /     QUIET TIME SHORTENED',W-40,46,15,'#c5bcdc',600,'right');
 text(heading,39,100,39,'#fff6ff',700);
 text(detail,41,138,22,'#e3dcf4',400);
 if(n!==4&&E.linkOpacity(a,b)&&visits.linkOpacity(a,b)>0){
   c.save();c.globalAlpha=visits.linkOpacity(a,b);
   const p=a.screen,q=b.screen;
   c.beginPath();c.moveTo(p.x+64,p.y);c.bezierCurveTo(p.x+209,p.y+65,q.x-186,q.y-66,q.x-54,q.y);
   c.strokeStyle='#c2adee88';c.lineWidth=1.7;c.stroke();c.restore();
 }

 const moods=[];

 stars.forEach((s,i)=>{
   art.tick(s,.05,time,opt,0,0);
   const nap=E.napping(s)&&n<4;
   if(nap)napFrames++;
   const v=nap||!s.visible?{...s,pose:art.poses.resting,current:'resting',blink:0,gazeX:0,gazeY:0}:visits.appearance(s)||s;
   const f=Math.max(0,Math.min(1,(6.5-t)/2.45)),alpha=s.visible?1:f*f*(3-2*f);
   const {x,y,r}=s.screen;
   c.save();c.globalAlpha=alpha;
   if(alpha>0){
     art.render(c,v,x,y,r*(.47+.53*alpha),opt);
     if(nap)E.paint(c,s,clock-.025);
     if(!s.visible)D.paint(c,s,t);
   }
   c.restore();
   const label=!s.visible?'Offline':nap?'Asleep':n===0&&E.busy(s)?'Wandering':v.current[0].toUpperCase()+v.current.slice(1);
   moods.push(label);
   text(s.a.name,i&&departed?840:x,512,26,s.color,650,'center');
   text(label,i&&departed?840:x,545,20,'#f3edff',400,'center');
 });
 visits.paint(c,dims);
 for(let j=0;j<5;j++){
   const w=201,x=41+j*209;
   c.fillStyle='#41355a';c.fillRect(x,589,w,3);
   c.fillStyle='#cca7ff';c.fillRect(x,589,w*Math.min(1,Math.max(0,(time-times[j])/((times[j+1]||33.3)-times[j]))),3);
 }
 return [n,moods,cv.toDataURL('image/jpeg',.92).split(',')[1]];
 };
 window.testMetrics=()=>({words:[...words],maxWalk,napFrames,woke,departed,drift:b.screen.y,stillConnected:a.visible});
 let ageNow,heading,detail,second=false;
 window.frameDemo=elapsed=>{
   if(elapsed<9.8){
     ageNow=7.7+Math.min(elapsed,8)*7.5+Math.max(0,elapsed-8);
     heading='Staying close';
     detail='After a happy chat, one follows the other for a minute. Time is sped up here.';
   }else{
     if(!second){
       second=true;
       const seq=[.85,.001,.09,.37,.74,.65,.8];visits=StarVisits.create(()=>seq.shift()??.4);
       for(let j=0;j<42;j++)visits.frame(stars,j,dims,opt,false);
     }
     ageNow=(elapsed-9.8)*1.6;
     heading=ageNow<6.5?'A different conversation':'Taking some space';
     detail=ageNow<6.5?'The stars meet again in a separate test.':'After a disagreement, they part and avoid pairing up for two minutes.';
   }
   if(elapsed===0){
     roam(21.3,18.9);
     for(let j=0;j<42;j++)visits.frame(stars,j,dims,opt,false);
     talking=true;
     for(let j=0;j<8;j++){place(11.2+j);visits.frame(stars,42+j,dims,opt,false)}
   }
   return render(18.9+elapsed*1.79/19.8);
 };
 return 19.8;
})()
