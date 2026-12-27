/* A short, silent scene between two quiet stars. All data is local to the
   canvas. Never synthesise a peer message, activity report or mood update. */
window.StarVisits=(()=>{
  'use strict';
  const endings=[
    ['giggly','joyful'],['angry','angry'],['confused','proud'],['annoyed','sheepish'],
    ['playful','surprised'],['content','happy'],['bashful','affectionate'],
    ['astonished','triumphant'],['amused','amused'],['hopeful','inspired'],
    ['curious','confused'],['frustrated','embarrassed'],['grateful','relieved']
  ];
  const fade=x=>Math.min(1,Math.max(0,x));
  const uiScale=d=>Math.min(1.2,Math.max(.85,d.ui));
  const smooth=x=>(x=fade(x),x*x*(3-2*x));
  // Plan once, using screen space for clearance. The offsets never get
  // written to the persisted homes, and follow the view during a resize.
  function rendezvous(a,b,stars,dims){
    const p=a.screen,q=b.screen,k=uiScale(dims);
    const gap=Math.max(142*k,(p.r+q.r)*1.84);
    const maxR=Math.max(p.r,q.r),edge=Math.max(57*k,maxR*1.3);
    const top=maxR*1.47+49*k,bottom=dims.h-maxR*1.4-40*k;
    if(dims.w<2*edge+gap||bottom<top)return null;
    const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
    const x=clamp((p.x+q.x)/2,edge+gap/2,dims.w-edge-gap/2);
    const y=clamp((p.y+q.y)/2,top,bottom);
    const direction=p.x<=q.x?1:-1;
    for(const shift of [0,-1,1,-2,2]){
      const cy=clamp(y+shift*(maxR*2.6+35*k),top,bottom);
      const ends=[x-direction*gap/2,x+direction*gap/2];
      const paths=[p,q].map((s,i)=>({x:ends[i]-s.x,y:cy-s.y}));
      const other=stars.filter(s=>s!==a&&s!==b&&s.visible&&s.screen);
      const clear=paths.every((delta,i)=>{
        const s=i?q:p;
        return other.every(({screen:o})=>{
          const dx=o.x-s.x,dy=o.y-s.y;
          const along=fade((dx*delta.x+dy*delta.y)/(delta.x**2+delta.y**2||1));
          const dist=Math.hypot(dx-delta.x*along,dy-delta.y*along);
          return dist>(s.r+o.r)*1.16 && Math.hypot(ends[i]-o.x,cy-o.y)>(s.r+o.r)*1.4;
        });
      });
      if(clear)return paths.map(d=>({x:d.x/dims.w,y:d.y/dims.h}));
    }
    return null;
  }
  // A visit is a local animation. Happy pairs stay together for one minute.
  // An argument sends both home along separate sides of the meeting place.
  function outcomeFor(moods){
    if(moods.includes('angry')||moods.includes('annoyed')||moods.includes('frustrated'))return 'space';
    if(moods.some(m=>['happy','joyful','affectionate','amused','playful','grateful','inspired'].includes(m)))return 'follow';
    return 'home';
  }
  function pairKey(a,b){return JSON.stringify([a.id,b.id].sort())}
  function startTrip(a,b,paths,ending,words,t,dims,cam){
    const mode=outcomeFor(ending);
    const duration=mode==='follow'?69.5:mode==='space'?16:9.5;
    const meeting=[a,b].map((s,i)=>({
      x:s.screen.x/dims.w+paths[i].x,y:s.screen.y/dims.h+paths[i].y
    }));
    return {pair:[a,b],paths,meeting,start:t,age:0,mode,duration,ending,words,camera:{...cam}};
  }
  function travel(scene,i,dims,cam){
    const {age,pair,mode,duration,meeting}=scene;
    const p=pair[i].screen;
    const homeX=p.x,homeY=p.y;
    const base=meeting[i];
    let x=base.x*dims.w,y=base.y*dims.h;
    const after=Math.max(0,age-7.7);
    const blend=smooth(age/1.65)*smooth((duration-age)/(mode==='space'?3:1.8));
    if(mode==='follow'&&after>0){
      // The follower takes the same winding route a little later, while
      // keeping its side of the pair. Leave space for the nameplates.
      const t=Math.max(0,after-i*.72);
      const arrive=smooth(t/2.3)*smooth((60-after)/2.3);
      const dx=Math.sin(.31*t)*.11+Math.sin(.52*t)*.025;
      const dy=Math.sin(.41*t)*.085+Math.sin(.23*t)*.06;
      const x0=Math.min(meeting[0].x,meeting[1].x),x1=Math.max(meeting[0].x,meeting[1].x);
      const rx=Math.max(pair[0].screen.r,pair[1].screen.r)*1.45;
      x+=arrive*Math.max(rx-x0*dims.w,Math.min((1-x1)*dims.w-rx,dx*dims.w));
      y+=arrive*Math.max(rx+20-y,Math.min(dims.h-y-rx-42,dy*dims.h));
    }else if(mode==='space'&&after>0){
      const side=base.x<meeting[1-i].x?-1:1;
      const edge=Math.max(1.48*p.r,62*uiScale(dims));
      const away=smooth(after/2.7);
      x+=(side<0?edge-x:dims.w-edge-x)*away;
      y+=side*Math.min(dims.h*.13,y-edge,dims.h-y-edge-50)*away;
    }
    // The meeting point travels with the sky, including during follow
    // and separation. Keep offsets relative to the newly projected homes.
    const old=scene.camera;
    x=dims.w*(.5+cam.z*(old.x-cam.x))+(x-dims.w*.5)*cam.z/old.z;
    y=dims.h*(.5+cam.z*(old.y-cam.y))+(y-dims.h*.5)*cam.z/old.z;
    return {x:(x-homeX)*blend,y:(y-homeY)*blend};
  }
  function create(random=Math.random){
    const offsets=new Map(),avoid=new Map();
    let returning=null;
    function shift(star,x,y){
      const p=star.screen;
      if(!p)return;
      offsets.set(star,{x,y});
      p.x+=x;p.y+=y;
    }
    function moveTogether(dims,cam){
      const next=scene.pair.map((s,i)=>travel(scene,i,dims,cam));
      scene.pair.forEach((s,i)=>shift(s,next[i].x,next[i].y));
    }
    function cancel(t){
      if(scene&&offsets.size)returning={since:t,from:new Map(offsets)};
      scene=null;
      offsets.clear();
    }
    function goHome(stars,t,blocked){
      if(!returning)return;
      const weight=1-smooth((t-returning.since)/.85);
      offsets.clear();
      if(weight<=0){returning=null;return}
      for(const [s,p] of returning.from){
        if(!stars.includes(s)||!s.visible||s.pinned||s===blocked?.agent)continue;
        if(Math.hypot(p.x,p.y)*weight>=1)shift(s,p.x*weight,p.y*weight);
      }
    }
    function linkOpacity(a,b){
      return busy(a)||busy(b)||offsets.has(a)||offsets.has(b)?0:1;
    }
    let scene=null,due=0,last=0,previous=-1;
    const index=n=>Math.floor(random()*n);
    function frame(stars,t,dims,opt,blocked,cam={x:.5,y:.5,z:1}){
      const gap=t-last;
      last=t;
      if(gap>5||gap<0||opt.visits===false||opt.explore===false||opt.reduced||
         !opt.expressions||!opt.speed||!opt.intensity||dims.w<320||dims.h<310){
        scene=returning=null;offsets.clear();due=0;return;
      }
      if(!due)due=t+25+random()*20;
      if(returning){goHome(stars,t,blocked);return}
      if(!scene&&t<due)return;
      const eligible=s=>{
        const p=s.screen,k=uiScale(dims);
        return p&&(scene||p.y>p.r*1.5+58*k&&p.y<dims.h-32*k&&p.x>58*k&&p.x<dims.w-58*k)&&
          !s.gesture&&!s.a.attention&&Exploration.available(s,t)&&!Flybys.busy(s);
      };
      if(blocked===true||blocked?.agent&&busy(blocked.agent)){
        cancel(t);goHome(stars,t,blocked);due=Math.max(due,t+9);return;
      }
      if(scene){
        scene.age=t-scene.start;
        if(scene.age>=scene.duration){scene=null;offsets.clear();return}
        if(!scene.pair.every(s=>stars.includes(s)&&eligible(s))){
          cancel(t);goHome(stars,t,blocked);return;
        }
        if(scene.mode==='space'&&scene.age>=7.7){
          avoid.set(pairKey(...scene.pair),scene.start+scene.duration+120);
        }
        moveTogether(dims,cam);
        return;
      }
      for(const [key,until] of avoid)if(until<=t)avoid.delete(key);
      const pool=stars.filter(eligible);
      due=t+4;
      if(pool.length<2)return;
      const a=pool.splice(index(pool.length),1)[0];
      let paths;
      const b=pool.find(s=>{
        if(s.a.board&&a.a.board&&s.a.board!==a.a.board)return false;
        if(avoid.has(pairKey(a,s)))return false;
        paths=rendezvous(a,s,stars,dims);
        return !!paths;
      });
      if(!b)return;
      let outcome=index(endings.length);
      if(outcome===previous)outcome=(outcome+1)%endings.length;
      previous=outcome;
      const bits=()=>index(64).toString(2).padStart(6,'0');
      scene=startTrip(a,b,paths,endings[outcome],[bits()+'?',bits(),bits()+'!'],t,dims,cam);
      due=t+85+random()*95;
    }
    function busy(s){return !!scene?.pair.includes(s)}
    function phase(s){
      if(!busy(s))return null;
      if(scene.age<1.65)return 'meeting';
      if(scene.age<7.7)return 'chat';
      if(scene.mode==='follow'&&scene.age<67.7)return scene.pair[0]===s?'leading':'following';
      if(scene.mode==='space'&&scene.age<13)return 'space';
      return 'returning';
    }
    function appearance(s){
      if(!busy(s))return null;
      const i=scene.pair.indexOf(s),t=scene.age;
      const partner=scene.pair[1-i].screen;
      const dx=partner.x-s.screen.x,dy=partner.y-s.screen.y;
      const weight=Math.min(fade(t/.4),fade((scene.duration-t)/1.3));
      const mood=t>10&&scene.mode==='follow'?'content':scene.ending[i];
      const end=fade((t-6.1)/.38), f=StellarArt.poses[mood];
      const look=StellarArt.poses.curious,len=Math.max(1,Math.hypot(dx,dy));
      return {...s,current:weight<.5?s.current:end<.5?'curious':mood,
        pose:s.pose.map((v,j)=>v+weight*(look[j]+end*(f[j]-look[j])-v)),
        gazeX:s.gazeX*(1-weight)+weight*dx/len,gazeY:s.gazeY*(1-weight)+weight*dy/len,
        roll:s.roll+.14*weight*dx/len};
    }
    function paint(c,dims){
      if(!scene)return;
      const elapsed=scene.age-1.65;
      if(elapsed<0||elapsed>=4.5)return;
      const i=Math.floor(elapsed/1.5),f=elapsed/1.5-i;
      const s=scene.pair[i%2],p=s.screen,k=uiScale(dims);
      c.save();
      c.translate(p.x,p.y-p.r*1.47-24*k);c.scale(k,k);
      c.globalAlpha*=Math.min(fade(f*7),fade((1-f)*6));
      c.fillStyle='#18112cf5';c.strokeStyle=s.color;c.lineWidth=1.4;
      c.beginPath();c.roundRect(-48,-16,96,32,13);c.fill();c.stroke();
      c.beginPath();c.moveTo(-5,15);c.lineTo(-1,21);c.lineTo(5,15);c.fill();c.stroke();
      c.font='bold 16px Consolas,monospace';c.textAlign='center';c.textBaseline='middle';
      c.fillStyle='#fff4ff';c.fillText(scene.words[i],0,1);
      c.restore();
    }
    return {frame,paint,busy,phase,appearance,linkOpacity,takeOffset:s=>offsets.get(s)};
  }
  return {...create(),create};
})();
