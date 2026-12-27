/* A dropped connection is immediately offline. Only the projected sprite
   eases away. Nothing here changes worker positions, timeouts or identity. */
window.Departures=(()=>{
  'use strict';
  const duration=6.5;
  const clamp=x=>Math.max(0,Math.min(1,x));
  function prepare(s,t,opt){
    const animated=opt.intensity>0&&opt.speed>0&&!opt.reduced&&
      !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if(!animated||!s.screen)return;
    const p=s.screen;
    s.departure={start:t,x:p.x,y:p.y,r:p.r,side:s.seed%2?-1:1};
    s.vanish=t+duration;
  }
  function cancel(s){
    s.departure=null;
    s.vanish=0;
  }
  function project(s,t,dims){
    const d=s.departure;
    if(!d)return;
    const u=clamp((t-d.start-.65)/(duration-.65));
    const f=u*u*(3-2*u);
    const side=d.x<dims.w*.3?-1:d.x>dims.w*.7?1:d.side;
    const lift=Math.min(dims.h*.34,Math.max(64,d.y-d.r*.4));
    s.screen={x:d.x+side*(Math.min(dims.w*.17,165)*f+Math.sin(u*Math.PI*2)*16),
              y:d.y-lift*f,r:d.r*(1-.32*f)};
  }
  function paint(c,s,t){
    if(!s.departure)return;
    const {x,y,r}=s.screen;
    const age=t-s.departure.start;
    c.save();
    c.lineJoin=c.lineCap='round';
    c.strokeStyle='#e4d4ff';c.shadowColor=s.color;c.shadowBlur=6;
    const alpha=c.globalAlpha;
    for(let j=0;j<3;j++){
      const f=(age*.5+j/3)%1;
      const k=Math.max(3,r*.095)*(1+f*.5);
      c.globalAlpha=alpha*Math.sin(f*Math.PI)*clamp(age*2);
      c.lineWidth=Math.max(1.3,k*.38);
      const a=x+(.72+.59*f)*r,b=y-(.85+f*.97)*r;
      c.beginPath();c.moveTo(a-k,b-k);c.lineTo(a+k,b-k);
      c.lineTo(a-k,b+k);c.lineTo(a+k,b+k);c.stroke();
    }
    c.restore();
  }
  // A separate decorative area for offline figures. No live slots, links,
  // notification badges, hit targets, messages or changes to saved status.
  let offDuty=[],sessionKey='';
  function sync(figures,opt,key){
    if(!opt.offlineBreaks||sessionKey!==key)offDuty=[];
    sessionKey=key;
    if(!opt.offlineBreaks)return;
    const eligible=figures.filter(s=>s.a.status==='disconnected'&&!s.visible)
      .sort((a,b)=>b.a.seen-a.a.seen).slice(0,4);
    offDuty=eligible.map(s=>{
      const old=offDuty.find(item=>item.source===s);
      if(old)return old;
      const actor=StellarArt.create({...s.a,energy:'quiet',workTimes:[]},0);
      return {source:s,actor};
    });
  }
  function lounge(c,t,dims,opt){
    if(!offDuty.length||!opt.offlineBreaks||dims.w<310||dims.h<350)return;
    const slots=offDuty.filter(item=>!(item.source.vanish>t))
      .slice(0,Math.max(1,Math.floor((dims.w-32)/102)));
    if(!slots.length)return;
    const animated=opt.intensity>0&&opt.speed>0&&!opt.reduced;
    const moment=animated?t*opt.speed:0, phase=moment%26;
    const talk=animated&&opt.visits!==false&&slots.length>1&&phase>17&&phase<23;
    const width=Math.max(192,slots.length*102),y=dims.h-201;
    const first=Math.floor(moment/26)%slots.length,second=(first+1)%slots.length;
    c.save();c.translate(14,y);c.beginPath();c.roundRect(0,0,width,111,15);
    c.fillStyle='#100c20e8';c.fill();c.strokeStyle='#a290d060';c.lineWidth=1;c.stroke();
    c.fillStyle='#c5badc';c.textAlign='left';c.font='600 12px "Segoe UI"';
    c.fillText('Offline  ·  On a break',12,19);
    slots.forEach(({actor:s},i)=>{
      const conversing=talk&&(first===i||second===i);
      const nap=!conversing&&(!animated||(moment+s.seed%31)%25<10);
      const x=(i+.5)*width/slots.length+12*Math.sin(moment*.59+i*4);
      const yy=62+4*Math.sin(moment*.86+i*7);
      const mood=nap?'resting':conversing?(phase<21?'curious':(i+first)%2?'playful':'amused'):'relaxed';
      const pose=StellarArt.poses[mood]||StellarArt.poses.content;
      const actor={...s,time:moment,pose,current:mood,gazeX:conversing?(i===first?1:-1):0,blink:0};
      StellarArt.render(c,actor,x,yy,18,opt);
      c.fillStyle='#ddd6f2';c.font='12px "Segoe UI"';c.textAlign='center';
      c.fillText(s.a.name,x,99,88);
      if(conversing&&i===(phase<20?first:second)){
        c.font='bold 12px Consolas';c.fillStyle=s.color;c.fillText(phase<20?'0101?':'1010!',x,37);
      }
    });
    c.restore();
  }
  return {prepare,cancel,project,paint,sync,lounge,duration};
})();