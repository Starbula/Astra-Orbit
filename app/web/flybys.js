/* Rare background visitors. Draw in the sky pass and apply a temporary expression
   to a copy of a star. Nothing here writes to the host, the feed or the agent. */
window.Flybys=(()=>{
  'use strict';
  const {PI,sin,cos,max,min,abs,hypot}=Math,tau=2*PI;
  const clamp=n=>max(0,min(1,n)),ease=n=>(n=clamp(n),n*n*(3-2*n));
  const colours=['#ac8aff','#7deff2','#ffc69e','#fca8e9','#a6caff'];
  function ellipse(c,x,y,a,b,fill,stroke,width=1){
    c.beginPath();c.ellipse(x,y,a,b,0,0,tau);
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
  }
  function shape(c,path,fill,stroke,width=1){
    const p=new Path2D(path);
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p)}
  }
  function gradient(g,...stops){
    stops.forEach((colour,i)=>g.addColorStop(i/(stops.length-1),colour));return g;
  }
  function glow(c,x,y,r,hue){
    const light=gradient(c.createRadialGradient(x,y,0,x,y,r),hue+'bb',hue+'31',hue+'00');
    c.fillStyle=light;c.fillRect(x-r,y-r,r*2,r*2);
  }
  function stone(c,x,y,r,angle,ice){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(r/20,r/20);
    shape(c,'M-19 -5L-9 -17L6 -19L18 -9L20 8L5 18L-8 16L-20 6Z',
          gradient(c.createLinearGradient(-13,-15,8,16),ice?'#c6f4ff':'#e3b4b3',ice?'#607ab8':'#896d96','#302849'),
          ice?'#88c5de':'#b89cbc',.8);
    shape(c,'M-18 -5L-8 -15L5 -18L-3 -4Z','#ffffff44');
    shape(c,'M0 -3L17 -8L18 7L6 15Z','#23113244');
    ellipse(c,-6,2,5,4,'#211c476b','#ddccff66',1.2);
    ellipse(c,7,-7,3,2.4,'#20153777','#ffe1ff55',.9);
    c.restore();
  }
  function rocks(c,t,v){
    for(const p of v.dust){
      const z=.45+.55*p.b, size=2+15*p.b**4;
      stone(c,((p.a-.5)*285-15*sin(t*.31))*z,(p.c-.5)*100+sin(3*p.a+t*.45)*12,
            size,p.a*13+t*(p.c-.5),v.variant%2);
    }
  }
  function world(c,t,v){
    const swatches=[['#ffe0a9','#c87773','#602f64'],['#e4fff9','#3eaece','#544795'],
      ['#fbd2ff','#b47ad5','#40417f'],['#f6ffca','#54c4a9','#3c589c']];
    const [day,sea,night]=swatches[v.variant%4];
    c.rotate(v.variant%2?-.27:.32);
    glow(c,0,0,82,sea);
    function rings(start){
      for(const [r,w,a] of [[61,4,'9a'],[66,2,'ce'],[70,1,'81'],[76,2,'77']]){
        c.beginPath();c.ellipse(0,0,r,r*.21,0,start,start+PI);
        c.strokeStyle=day+a;c.lineWidth=w;c.stroke();
      }
    }
    const orbit=t*.39,moon=()=>stone(c,89*cos(orbit),25*sin(orbit),7,t*.21,true);
    if(sin(orbit)<0)moon();
    if(v.variant%3)rings(PI);
    c.save();
    ellipse(c,0,0,39,39,gradient(c.createLinearGradient(0,-39,0,39),day,sea,night),day,1);
    c.clip();
    for(let i=0;i<13;i++){
      const y=i*6-36,d=sin(t*.25+i)*3;
      c.beginPath();c.moveTo(-48,y);c.bezierCurveTo(-19,y+4+d,8,y-2+d,48,y+4);
      c.strokeStyle=i%2?day+'63':night+'49';c.lineWidth=1+(i%4);c.stroke();
    }
    ellipse(c,25*sin(t*.34),-8,10,3,night+'65',day+'bb',1.8);
    const shade=gradient(c.createRadialGradient(-16,-16,4,-12,-12,53),'#fffada33','#ffffff00','#100d35c9');
    c.fillStyle=shade;c.fillRect(-40,-40,80,80);c.restore();
    if(v.variant%3)rings(0);
    if(sin(orbit)>=0)moon();
  }
  function binary(c,t,v){
    c.rotate(-.38);
    const x=32*cos(t*.52),y=13*sin(t*.52);
    for(const k of [1,-1]){
      const r=k===1?12:7,hue=k===1?v.hue:'#ffca96';
      c.save();c.translate(x*k,y*k);
      glow(c,0,0,r*4.7,hue);
      c.rotate(t*.13*k);StellarArt.spark(c,0,0,r*2.2,hue);
      ellipse(c,0,0,r,r,gradient(c.createRadialGradient(-2,-3,0,0,0,r),'#ffffff','#fffbf7',hue));
      c.restore();
    }
    for(const p of v.dust){
      const a=p.a*tau+t*.25,r=45+25*p.b;
      ellipse(c,cos(a)*r,sin(a)*r*.38,1.25,.85,'#def7ffbc');
    }
  }
  function comet(c,t,v){
    c.rotate(.08*sin(t*.56));
    for(let i=0;i<6;i++){
      const y=(i-2.5)*10+6*sin(t*1.3+i);
      c.beginPath();c.moveTo(3,0);c.quadraticCurveTo(-60,y*.24,-163+i*8,y);
      c.strokeStyle=gradient(c.createLinearGradient(-160,0,0,0),v.hue+'00',v.hue+'45','#e7fcffac');
      c.lineWidth=i===3?9:2.5;c.stroke();
    }
    for(const p of v.dust){
      const u=(p.a+t*.54)%1;
      c.save();c.globalAlpha*=1-u;
      StellarArt.spark(c,-135*u,(p.b-.5)*(9+28*u),1+p.c*2,v.hue);c.restore();
    }
    glow(c,0,0,41,v.hue);stone(c,0,0,11,t*.68,true);glow(c,-2,0,15,'#cffaff');
  }
  function rocket(c,t,v){
    c.rotate(.08*sin(t*1.5));glow(c,-30,0,29,v.hue);
    for(const d of [-1,1]){
      c.save();c.scale(1,d);
      shape(c,'M-18 3L-36 24L-10 19L9 7Z','#d15a8e','#ffc8ea');
      shape(c,'M-23 3L-'+(73+7*cos(t*10))+' 9L-23 13Z',gradient(c.createLinearGradient(-78,0,-21,0),v.hue+'00',v.hue,'#ffffff'));
      c.restore();
    }
    shape(c,'M-25 -10Q13 -23 39 0Q13 23 -25 10Z',
      gradient(c.createLinearGradient(0,-14,0,14),'#ffffff','#b3aecf','#423963'),'#e7e3ff');
    shape(c,'M19 -11Q32 -7 39 0Q31 7 19 11Z','#f08091');
    for(const x of [-11,5])ellipse(c,x,-2,5,5,'#225080','#ffedcc',2);
    ellipse(c,4,-3,2,2,'#a3faff');
  }
  function probe(c,t,v){
    c.rotate(t*.28);glow(c,0,0,36,v.hue);
    for(const k of [-1,1]){
      c.save();c.scale(k,1);
      c.fillStyle='#8d8daf';c.fillRect(6,-1,26,2);
      c.fillStyle='#766cca';c.fillRect(18,-13,38,26);
      for(let i=0;i<4;i++)for(let j=0;j<3;j++){
        c.fillStyle=i===Math.floor(t*1.5)%4?'#89b6ff':'#363a87';
        c.fillRect(19+i*9,-12+j*8,8,7);
      }
      c.restore();
    }
    c.fillStyle='#d59349';c.fillRect(-11,-15,22,31);
    c.fillStyle='#ffde90';c.fillRect(-6,-12,8,25);
    shape(c,'M-17 -25Q0 0 17 -25Z','#dfebff','#fffffb');
    shape(c,'M0 -18V-37',null,'#ffeaaa',2);
    ellipse(c,0,-37,3,3,'#ff9399');glow(c,0,-37,6+2*sin(t*3),'#ff9988');
  }
  function alien(c,t,v){
    const skin=['#92efcb','#faa9df','#b3c1ff'][v.variant%3];
    c.rotate(.08*sin(t*2));glow(c,0,2,57,'#63dacb');
    ellipse(c,0,-8,29,31,'#93d4ff28','#b3eeff',1.7);
    ellipse(c,0,4,46,11,'#52458d','#d4c1ff',1.5);
    for(const k of [-1,1]){
      const x=k*17+sin(t*3)*2;
      shape(c,'M'+k*8+' -17L'+x+' -31',null,skin,2);
      ellipse(c,x,-31,3,3,skin);
    }
    ellipse(c,0,-10,19,15,skin);
    for(const k of [-1,1]){
      const x=k*8+2*cos(t*1.7);
      ellipse(c,x,-12,4,5,'#24203c');
      ellipse(c,x+1,-14,1.6,1.6,'#ffffff');
    }
    shape(c,'M-4 -5Q0 0 4 -5',null,'#213946',1.6);
    shape(c,'M-24 -18Q-20 -32 -9 -33',null,'#ffffffad',2.3);
    shape(c,'M-46 5Q0 19 46 5Q0 41 -46 5Z',
      gradient(c.createLinearGradient(0,6,0,23),'#cbcaff','#776bbb','#35296a'),'#d7c5ff');
    for(let i=-2;i<=2;i++){
      const x=i*14,y=16-i*i*1.25;
      ellipse(c,x,y,3,2,i%2?'#ffdc99':'#97ffe4');
    }
  }
  function speech(c,x,y,t,v,w){
    const fade=ease((t-.31)*10)*ease((.71-t)*10);
    if(!fade)return;
    c.save();c.globalAlpha*=fade;c.font='600 14px "Segoe UI",sans-serif';
    const width=c.measureText(v.words).width+26;
    const cx=max(width/2+6,min(w-width/2-6,x)),cy=y-65*v.scale-15;
    c.beginPath();c.roundRect(cx-width/2,cy-16,width,32,13);
    c.fillStyle='#e5fff7';c.fill();
    c.beginPath();c.moveTo(cx-6,cy+14);c.lineTo(cx+5,cy+14);c.lineTo(x,cy+24);c.fill();
    c.fillStyle='#241b40';c.textAlign='center';c.textBaseline='middle';
    c.fillText(v.words,cx,cy);c.restore();
  }
  // A school of bioluminescent rays propels itself with travelling wing beats.
  function rays(c,t,v){
    for(let i=3;i>=0;i--){
      c.save();c.translate(-i*32,(i%2?19:-14)+6*sin(t+i));c.scale(1-i*.13,1-i*.13);
      glow(c,0,0,32,v.hue);
      for(const k of [-1,1]){
        c.save();c.scale(1,k);
        const lift=17+10*sin(t*2.5-i);
        shape(c,'M17 0Q7 11 -13 '+lift+'Q-7 11 -19 0Z',v.hue+'88','#f4edff');
        shape(c,'M-17 0Q-34 '+(6*cos(t*3+i))+' -48 0',null,v.hue,1.25);
        ellipse(c,9,2,1.6,1.6,'#fff');c.restore();
      }
      c.restore();
    }
  }
  const draw={alien,rocks,world,binary,comet,rocket,probe,rays};
  const lines=['Oh! AI life forms!','Hello, tiny suns!','Is this the Milky Way?','A whole swarm!','Lovely orbits!','Any sign of Earth?'];
  const live=s=>s.visible&&!s.vanish&&s.screen&&s.a&&!s.a.inferred&&!ended(s.a);
  const onBreak=s=>window.Exploration?.solo?.(s)||window.Exploration?.napping?.(s)||window.StarVisits?.busy?.(s);
  // The same visitor can prompt different reactions. Other names get a
  // consistent temperament rather than all copying the coordinator.
  const temperaments=['astra','verification','interface','bridge'];
  const responses={
    alien: ['awestruck','confused','delighted','curious'],
    rocks: ['curious','skeptical',null,'startled'],
    world: ['dreamy',null,'awestruck','intrigued'],
    binary:['inspired','curious','delighted',null],
    comet: ['awestruck','astonished','excited','surprised'],
    rocket:[null,'intrigued','amused','excited'],
    probe: ['puzzled','curious',null,'confused'],
    rays:  ['delighted','puzzled','awestruck','curious']
  };
  const labels={};
  for(const factory of [window.Phenomena,window.SpaceFauna]){
    if(!factory)continue;
    const extra=factory({shape,ellipse,glow,gradient,stone});
    Object.assign(draw,extra.draw);
    Object.assign(responses,extra.responses);
    Object.assign(labels,extra.labels);
  }
  function temperament(s){
    const name=(s.a.original||s.a.name||s.id).toLowerCase().trim();
    const role=temperaments.indexOf(name);
    return role>=0?role:StellarArt.hash(name+s.id)%4;
  }
  function badge(c,s,pose,k,w,h){
    const {x,y,r}=s.screen;
    const size=max(10,min(18,r*.41));
    const side=x+r+size*2>w?-1:1;
    const mark=/puzzled|confused|curious|skeptical|intrigued/.test(pose)?'?':
      /surprised|astonished|startled|excited/.test(pose)?'!':'✦';
    const tint=mark==='?'?'#acf1ff':mark==='!'?'#ffcf9f':'#fff3ad';
    const cx=x+side*(r*.87+size*.53),cy=max(size+4,y-r*.88-size*.61);
    if(cx<0||cx>w||cy>h)return;
    c.save();c.globalAlpha*=k;c.translate(cx,cy);c.rotate(.14*side);
    glow(c,0,0,size*1.75,tint);
    ellipse(c,0,0,size,size,'#241843',tint,1.5);
    c.textAlign='center';c.textBaseline='middle';
    c.font='bold '+Math.round(size*1.5)+'px "Segoe UI",sans-serif';
    c.fillStyle=tint;c.fillText(mark,0,0);c.restore();
  }
  // A shuffled cycle avoids repeats without making encounters predictable.
  const home={x:.5,y:.5,z:1};
  const sizeAt=({w,h})=>min(1.24,max(.62,min(w/780,h/620)));
  // Pick a route through the opening view once. A pan or zoom during the
  // crossing must never move the route, restart the clock or clip the flight.
  function flightPath(camera,dims,lane,arc){
    return {
      x:camera.x,y:camera.y+(lane-.5)/camera.z,
      width:1/camera.z+300*sizeAt(dims)/dims.w,
      arc:arc/camera.z,bob:6/dims.h
    };
  }

  function create(random=Math.random,motion=window.matchMedia?.('(prefers-reduced-motion: reduce)')){
    let current=null,due=0,last=0,sessionId='',pool=[],lastKind='';
    const pick=a=>a[Math.floor(random()*a.length)];
    function begin(stars,dims,camera){
      if(!pool.length)pool=Object.keys(draw);
      const kind=pick(pool.length>1?pool.filter(k=>k!==lastKind):pool);
      pool.splice(pool.indexOf(kind),1);lastKind=kind;
      // Favour a pass near a visible face over the emptiest corner.
      const points=stars.map(s=>s.screen);
      const k=sizeAt(dims)*camera.z;
      const margin=Math.min(dims.h*.30,kind==='alien'?65*k+48:58*k+20);
      const wanted=Math.min(dims.h*.24,90*k+18);
      const lanes=points.flatMap(p=>[-1,1].map(side=>
        max(margin,min(dims.h-margin,p.y+side*(p.r+wanted)))));
      const cost=y=>{
        const clear=min(...points.map(p=>abs(p.y-y)-p.r));
        return abs(clear-wanted)+3*max(0,wanted*.75-clear)+.04*abs(y-dims.h*.5);
      };
      const lane=lanes.sort((a,b)=>cost(a)-cost(b))[0]/dims.h;
      const v={kind,elapsed:0,duration:kind==='comet'?9:kind==='alien'?16:11+random()*5,
        sign:random()<.5?-1:1,hue:pick(colours),variant:Math.floor(random()*2000),
        words:pick(lines),path:flightPath(camera,dims,lane,random()*.08-.04),
        dust:Array.from({length:21},()=>({a:random(),b:random(),c:random()})),
        looks:new Map()};
      const observers=stars.filter(s=>!onBreak(s)&&!s.gesture&&!s.a.attention);
      for(const s of observers){
        const i=temperament(s),pose=responses[kind][i];
        v.looks.set(s.id,{u:.14+.034*i+.033*random(),pose,tilt:[.29,.38,.32,.24][i]});
      }
      if(observers.length&&![...v.looks.values()].some(r=>r.pose)){
        v.looks.get(observers[0].id).pose='curious';
      }
      return v;
    }
    function reset(){current=null;due=0;last=0}
    function frame(c,t,active,dims,opt,camera=home){
      if(!state||preview||offline||!visible||document.hidden||session()?.archived||
         !opt.speed||!opt.intensity||opt.reduced||motion?.matches||opt.flybys===false||dims.w<260||dims.h<300||
         active.length===0||!active.some(live)){
        reset();return;
      }
      if(state.session!==sessionId||t<last||t-last>5){reset();sessionId=state.session}
      const dt=t-last;last=t;
      if(!due)due=t+120+random()*100;
      if(!current&&t<due)return;
      if(!current&&!active.some(s=>live(s)&&!s.gesture&&!onBreak(s)&&!s.a.attention))return;
      if(document.querySelector('#board:not([hidden]),#feed:not([hidden]),#shade:not([hidden]),#gestures:not([hidden])')){
        if(current)current=null;
        due=max(due,t+18);return;
      }
      if(!current){
        const nearby=active.filter(s=>live(s)&&s.screen.x>0&&s.screen.x<dims.w&&s.screen.y>0&&s.screen.y<dims.h);
        if(!nearby.length)return;
        current=begin(nearby,dims,camera);
        due=t+155+random()*140;
      }
      const v=current;
      v.rate=min(1.7,max(.5,opt.speed));
      v.elapsed+=min(dt,.2)*v.rate;
      const u=v.elapsed/v.duration;
      if(u>=1){current=null;return}
      const {w,h}=dims;
      const k=v.scale=sizeAt(dims)*camera.z;
      const progress=v.kind==='alien'?u+.118*sin(tau*u):u;
      const path=v.path;
      const {x,y}=Cosmos.projectPoint(
        path.x+v.sign*(progress-.5)*path.width,
        path.y+path.arc*sin(PI*u)+path.bob*sin(v.elapsed*1.5),dims,camera);
      v.x=x;v.y=y;
      v.expressions=opt.expressions;
      c.save();c.globalAlpha*=ease(u*8)*ease((1-u)*8)*min(1,opt.intensity);
      c.save();c.translate(x,y);c.scale(k*v.sign,k);c.lineCap=c.lineJoin='round';
      draw[v.kind](c,v.elapsed,v);c.restore();
      if(v.kind==='alien'&&x>=0&&x<=w&&y<=h&&y>65*k+38&&document.querySelector('#thought')?.hidden)
        speech(c,x,y,u,v,w);
      if(v.expressions)for(const s of active){
        const a=appearance(s,t);
        if(a!==s)badge(c,s,v.looks.get(s.id).pose,a.visitWeight,w,h);
      }
      c.restore();return v.kind;
    }
    function appearance(s,t){
      const v=current,look=v?.looks.get(s.id);
      if(!v?.expressions||!look?.pose||!live(s)||s.gesture||s.a.attention||s.a.typing_until>Date.now()/1000||
         onBreak(s)||
         s.until>t||t-s.chatAt<2||window.Distraction?.active(s.id)){
        if(look)look.turn=null;
        return s;
      }
      const age=v.elapsed-look.u*v.duration;
      // Even the last observer starts before 28% of the crossing.
      // Leave enough room to ease back to the live mood before it ends.
      const span=min(9.5,v.duration*.70);
      if(age<=0||age>=span)return s;
      const dx=v.x-s.screen.x,dy=v.y-s.screen.y,len=max(76,hypot(dx,dy));
      // Ease into the look even if it started late. Filter the direction,
      // not the worker's actual pose, and limit how fast the face can turn
      // when a visitor crosses overhead. Badge and star share one sample.
      const turn=look.turn??={since:t,last:t,x:dx/len,y:dy/len};
      const dt=max(0,min(.1,t-turn.last));
      turn.last=t;
      const mx=dx/len-turn.x,my=dy/len-turn.y;
      const blend=min(1-Math.exp(-dt*5),1.52*dt/max(.001,hypot(mx,my)));
      turn.x+=mx*blend;turn.y+=my*blend;
      const k=ease((t-turn.since)/1.3)*ease((span-age)/(1.5*v.rate));
      const pose=StellarArt.poses[look.pose];
      return {...s,pose:s.pose.map((x,i)=>x+(pose[i]-x)*k),current:k>.55?look.pose:s.current,
        visitWeight:k,gazeX:s.gazeX*(1-k)+2.2*turn.x*k,gazeY:s.gazeY*(1-k)+2.1*turn.y*k,
        roll:s.roll+look.tilt*turn.x*k,scale:s.scale*(1+.06*k)};
    }
    // Expose only the visible crossing for this observer, never a second
    // simulated visitor. Sleeping and visiting stars retain their own scene.
    function observation(s){
      const v=current,look=v?.looks.get(s.id);
      if(!v?.expressions||!look?.pose||!live(s)||onBreak(s))return null;
      const age=v.elapsed-look.u*v.duration,left=min(9.5,v.duration*.70)-age;
      if(age<0||left<=0)return null;
      return {x:v.x,y:v.y,kind:v.kind,sign:v.sign,scale:v.scale,left};
    }
    return {frame,appearance,reset,observation,busy:s=>!!(current?.expressions&&current.looks.get(s.id)?.pose)};
  }
  return {...create(),create,labels,count:Object.keys(draw).length};
})();
