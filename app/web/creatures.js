/* Shared celestial portraits. All drawing coordinates in this module are relative
 * to the luminous core, so each face and layer works in the sky and in small icons.
 * No movement or expression here changes an agent's actual state. */
(() => {
  'use strict';
  const TAU = 2 * Math.PI;
  const {sin, cos, min, max, abs, exp, PI, round} = Math;
  const clamp = (v, a, b) => min(b, max(a,v));
  const hash = s => {
    let n = 2166136261;
    for (const c of String(s)) n = Math.imul(n ^ c.charCodeAt(0),16777619);
    return n >>> 0;
  };
  const random = seed => () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Radius, off-axis gaze, rotation and movement are taken from the reference.
  const bodies = {
    astra: {color:'#bc89ff', radius:64, fx:.165, fy:-.075, rot:-.27, speed:.64, sway:3.6, tilt:.023, tail:-1.95, portrait:5.4},
    lyra:  {color:'#ff8acc', radius:34, fx:.00, fy:-.02, rot:-.22, speed:1.22, sway:4.8, tilt:.050, tail:-.25, portrait:5.3},
    orion: {color:'#579dff', radius:34, fx:.18, fy:-.015, rot:.045, speed:.87, sway:3.6, tilt:.024, tail:-2.56, portrait:5.0},
    sage:  {color:'#8cf1c4', radius:38, fx:.245, fy:-.15, rot:-.13, speed:.56, sway:3.2, tilt:.038, tail:-2.32, portrait:4.9},
    sol:   {color:'#ffc16d', radius:32, fx:-.165, fy:-.055, rot:.065, speed:1.4, sway:4.8, tilt:.043, tail:-1.16, portrait:5.2},
    echo:  {color:'#69e6ff', radius:32, fx:-.24, fy:-.055, rot:-.02, speed:1.13, sway:4.6, tilt:.065, tail:-.45, portrait:5.0}
  };
  const names = Object.keys(bodies);
  for (const [name,b] of Object.entries(bodies)) {
    b.img = new Image();
    b.img.src = 'assets/' + name + '.png';
  }

  // Closed eyes use a quadratic stroke, open eyes use softly luminous ovals.
  // All values interpolate together on a mood change.
  // left/right openness, left/right arch, smile, mouth width, open mouth,
  // brow angle, float amount, energy, tilt, eye size
  const poses = {
    joyful:[0,0,-0.28,-0.28,0.25,0.36,0.06,0,1.4,1.3,1.2,1.1],
    delighted:[1,1,0,0,0.32,0.27,0,-0.06,1.22,1.28,1,1.23],
    amused:[0.67,0.08,0,-0.18,0.2,0.29,0,0.02,1,1.1,1.2,1],
    playful:[0.05,1,-0.24,0,0.19,0.29,0,0.08,1.24,1.24,1.52,1.15],
    giggly:[0.02,0.02,-0.26,-0.22,0.12,0.26,0.08,0.05,1.5,1.07,1.88,0.95],
    proud:[0.15,0.15,-0.17,-0.17,0.16,0.3,0,0.28,0.75,1.14,0.52,1],
    triumphant:[0.14,0.14,-0.24,-0.24,0.25,0.38,0.08,0.4,1.5,1.42,1.8,1.13],
    grateful:[0,0,0.16,0.16,0.26,0.18,0,-0.04,0.7,1.22,0.7,1],
    touched:[0.94,0.94,0,0,0.19,0.22,0,-0.26,0.64,1.14,0.74,1.13],
    affectionate:[1,1,0,0,0.23,0.18,0,0,0.8,1.17,0.9,1.1],
    bashful:[0.12,0.12,0.17,0.17,0.13,0.15,0,-0.27,0.64,0.91,1.52,0.83],
    sheepish:[0.64,0.04,0,0.16,0.11,0.24,0,-0.34,0.69,0.86,1.82,0.88],
    hopeful:[1,1,0,0,0.14,0.18,0,-0.28,0.85,1.19,1.15,1.25],
    optimistic:[1,0.1,0,-0.24,0.25,0.25,0,0.02,0.86,1.12,0.97,1.15],
    confident:[0.64,0.66,0,0,0.16,0.27,0,0.3,0.66,1.19,0.74,1],
    calm:[0.07,0.07,0.09,0.1,0.08,0.19,0,0,0.24,0.88,0.52,0.91],
    serene:[0,0,0.19,0.19,0.22,0.19,0,0,0.35,1.04,0.45,0.92],
    sleepy:[0.32,0.29,0,0,0.04,0.15,0.12,-0.17,0.2,0.65,0.9,0.82],
    dreamy:[0.14,0.17,-0.15,-0.13,0.12,0.23,0,0,0.62,1.07,1.5,0.9],
    pensive:[0.42,0.5,0,0,-0.036,0.16,0,-0.27,0.5,0.82,1,0.96],
    absorbed:[0.58,0.58,0,0,0,0.12,0,0.32,0.33,0.94,0.26,0.87],
    analytical:[0.98,0.45,0,0,-0.01,0.19,0,0.23,0.44,0.98,0.32,1.09],
    intrigued:[1.12,0.68,0,0,0.065,0.14,0.075,-0.05,0.97,1.15,2.13,1.18],
    surprised:[1.1,1.1,0,0,0.025,0.19,0.17,-0.1,1.1,1.17,1.18,1.29],
    astonished:[1,1,0,0,0,0.32,0.195,-0.3,1.19,1.27,1.51,1.21],
    awestruck:[1,1,0,0,0.16,0.23,0.14,-0.05,1.01,1.36,1.56,1.21],
    eager:[0.87,0.86,0,0,0.25,0.27,0.075,0.24,1.42,1.31,0.93,1.13],
    hesitant:[0.68,0.83,0,0,-0.07,0.2,0,-0.27,0.65,0.91,1.3,0.97],
    skeptical:[0.87,0.32,0,0,-0.054,0.23,0,0.19,0.46,0.88,1.63,0.99],
    puzzled:[0.9,0.08,0,0.13,-0.04,0.2,0.073,0.17,0.89,0.94,2,1.1],
    uneasy:[0.81,0.76,0,0,-0.08,0.25,0,-0.21,0.8,0.86,1.11,0.88],
    nervous:[0.76,0.75,0,0,0.084,0.25,0,-0.39,1,0.97,1.32,0.94],
    anxious:[1,1,0,0,-0.17,0.19,0,-0.44,1.1,0.93,1.03,1.08],
    startled:[1.02,1.02,0,0,0.01,0.2,0.145,0.04,1.45,1.17,1.75,0.81],
    embarrassed:[0.09,0.1,-0.14,-0.14,-0.06,0.18,0,-0.27,0.86,1.07,1.53,0.9],
    sad:[0.81,0.79,0,0,-0.26,0.25,0,-0.4,0.41,0.73,0.64,0.98],
    tearful:[0,0,0.14,0.14,-0.19,0.18,0,-0.4,0.53,0.76,1,0.88],
    wistful:[0.6,0.61,0,0,0.087,0.18,0,-0.29,0.41,0.92,0.93,0.89],
    discouraged:[0.22,0.23,0,0,-0.177,0.24,0,-0.39,0.23,0.71,0.53,0.86],
    annoyed:[0.49,0.43,0,0,-0.04,0.24,0,0.5,0.53,0.95,0.51,1.02],
    angry:[0.7,0.7,0,0,-0.19,0.3,0,0.66,1,1.13,1,0.95],
    exasperated:[0.04,0.04,0.18,0.18,-0.1,0.27,0.11,0.45,0.97,0.93,1.4,0.89],
    resolute:[0.91,0.91,0,0,0.025,0.23,0,0.52,0.61,1.2,0.4,1.09],
    happy:        [1,1,0,0, .17,.20,0, 0,1,1,1,1],
    excited:      [0,0,-.21,-.21,.18,.26,0,0,1.36,1.29,1.25,1.04],
    content:      [0,0,.125,.11,.135,.18,0,0,.64,.96,.7,.93],
    curious:      [1,1,0,0,.02,.145,.12,0,.91,1.04,2.3,1.18],
    focused:      [.78,.78,0,0,.036,.21,0,.13,.5,1,.34,.95],
    determined:   [.66,.66,0,0,.105,.23,0,.44,.74,1.10,.46,1.05],
    patient:      [.74,.74,.09,.09,.085,.18,0,-.10,.41,.92,.70,.98],
    relaxed:      [0,0,.12,.12,.15,.205,0,0,.64,.86,.84,.94],
    bored:        [.28,.28,0,0,-.065,.21,0,-.02,.16,.68,.55,1],
    disappointed: [0,0,.12,.12,-.17,.245,0,-.3,.33,.72,.61,.98],
    thinking:     [.12,.15,.095,.115,.042,.16,0,0,.64,.90,.85,.95],
    confused:     [.43,1,.01,0,-.03,.21,.015,.24,.91,.93,2.85,.96],
    frustrated:   [.36,.36,-.04,-.04,-.125,.23,0,.4,1.1,1.07,.85,.96],
    concerned:    [.81,.81,0,0,-.12,.20,0,-.26,.62,.72,.69,.96],
    overwhelmed:  [1,1,0,0,-.075,.26,.068,-.12,1.12,1.13,1.3,1.27],
    waiting:      [.79,.79,0,0,.06,.16,0,0,.34,.85,.46,.96],
    relieved:     [0,0,.15,.15,.165,.23,0,0,.84,1.10,.88,.9],
    accomplished: [1,1,0,0,.23,.31,.016,0,1.23,1.34,1.4,1.07],
    inspired:     [1,1,0,0,.165,.25,.049,0,1.28,1.26,1.35,1.17],
    resting:      [0,0,.105,.105,.07,.15,0,0,.31,.65,.50,.96],
    neutral:      [.9,.9,0,0,.02,.18,0,0,.62,.95,.70,.97]
  };
  const validColor = c => /^#[0-9a-f]{6}$/i.test(c);
  function hue(color) {
    const [r,g,b] = color.slice(1).match(/../g).map(x => parseInt(x,16));
    const hi=max(r,g,b), d=hi-min(r,g,b);
    return d ? 60*(hi===r ? (g-b)/d : hi===g ? 2+(b-r)/d : 4+(r-g)/d) : 0;
  }

  function create(a,t) {
    const id = String(a.id), seed = hash(id), rand = random(seed);
    const dots = Array.from({length:120},() => ({
      angle:TAU*rand(), phase:TAU*rand(), size:.35+rand()**3*1.55,
      r:rand(), rate:.2+rand()*.65
    }));
    const s = {
      id, seed, dots, phase:rand()*TAU, rate:.91+rand()*.18, blinkSpan:3.8+rand()*2.3,
      x:0,y:0, scale:1, roll:0, gazeX:0, gazeY:0, blink:1,
      formed:t, selectedAt:-100,until:-100, reaction:'', energy:'', time:0, glow:1
    };
    assign(s,a);
    s.pose = (poses[s.mood] || poses.neutral).slice();
    return s;
  }

  function assign(s,a) {
    const name = String(a.creature || a.name || '').toLowerCase();
    s.key = Object.hasOwn(bodies,name) ? name : names[s.seed % names.length];
    s.b = bodies[s.key];
    s.color = validColor(a.color) ? a.color : s.b.color;
    s.face = a.face || 'classic';
    s.energy = a.energy || 'natural';
    s.a = a;
    const mood=String(a.mood || 'neutral').toLowerCase();
    s.mood = Object.hasOwn(poses,mood)?mood:'neutral';
    const key = s.key + s.color;
    if (key !== s.textureKey) {
      s.textureKey = key;
      s.tint = hue(s.color) - hue(s.b.color);
      s.texture = null;
    }
  }

  function tick(s,dt,t,opt,lookX,lookY) {
    const move = opt.reduced ? 0 : opt.intensity;
    const reaction=s.gesture && t-s.gesture.start<3 ? s.gesture.mood : null;
    const distracted=window.Distraction?.active(s.id);
    const mood = opt.expressions ? (reaction || (distracted?'confused':null) || (t<s.until && s.reaction ? s.reaction : s.mood)) : 'neutral';
    const target = poses[mood] || poses.neutral;
    const mix = opt.reduced ? 1 : 1-exp(-dt*9);
    for(let i=0; i<s.pose.length; i++) s.pose[i]+=(target[i]-s.pose[i])*mix;
    s.current = mood;
    s.time += dt * opt.speed * s.rate * s.b.speed * (move ? .60+.40*s.pose[8] : 0);
    const u = s.time+s.phase;
    const wobble = mood==='frustrated' ? .35*sin(5.8*u) : mood==='overwhelmed' ? .32*cos(7*u)*sin(3*u) : 0;
    const amp = move*s.b.sway*s.pose[8];
    const selected = max(0,1-(t-s.selectedAt)/.9);
    const pop = sin(selected*PI);
    s.x = amp*(.63*cos(u*.72)+.32*sin(u*.41)+wobble);
    s.y = amp*(sin(u*1.29)+.22*sin(u*2.19)+wobble-pop);
    s.roll = move*(s.b.tilt*s.pose[10]*sin(u*.87)+pop*.055);
    s.scale = 1+move*(.012*sin(u*1.45)+pop*.073);
    s.glow = s.pose[9]*(1+move*(.085*cos(u*1.33)+wobble*.13));
    const blink = (s.time/s.b.speed+s.phase)%s.blinkSpan;
    s.blink = (opt.expressions && move && opt.speed && mood!=='resting') ?
      clamp((abs(blink-.14)-.018)/.078,0,1) : 1;
    const soft = opt.reduced ? 0 : 1-exp(-9*dt);
    s.gazeX += (lookX-s.gazeX)*soft;
    s.gazeY += (lookY-s.gazeY)*soft;
  }

  // A four-point diffraction spike with a white core. Coordinates are CSS pixels.
  function spark(c,x,y,n,color,alpha=1) {
    if (n<.2 || alpha<=0) return;
    c.save();
    c.translate(x,y); c.scale(n,n);
    c.globalAlpha *= min(1,alpha);
    c.fillStyle = color;
    c.beginPath(); c.arc(0,0,.36,0,TAU); c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(0,-1.2);
    c.quadraticCurveTo(.07,-.1,.94,0);
    c.quadraticCurveTo(.07,.1,0,1.2);
    c.quadraticCurveTo(-.07,.1,-.94,0);
    c.quadraticCurveTo(-.07,-.1,0,-1.2);
    c.fill(); c.restore();
  }

  function face(c,s,r,small,portrait) {
    const b=s.b, p=s.pose, style=s.face;
    const k = style==='tiny' ? .76 : style==='wide' ? 1.16 : 1;
    const aa = small ? 1.13 : 1;
    c.save();
    c.translate(r*((portrait ? b.fx*.45 : b.fx)+s.gazeX*.069),
      r*((portrait ? b.fy*.55 : b.fy)+s.gazeY*.057));
    c.rotate(b.rot + s.gazeX*.018);
    c.scale(r*k/100,r*k/100);
    c.lineCap='round'; c.lineJoin='round';
    const wide = s.key==='lyra' ? 46 : 39;
    const line = (r<23 ? 6.4 : s.key==='astra' ? 3.35 : s.key==='lyra' ? 5.85 : 5.2)*aa/k;
    const eyeX = 9.1 * p[11] * aa, eyeY = 12.6 * p[11] * aa;
    const mood=s.current||s.mood;
    const sparkle = style==='sparkle' || ['inspired','hopeful','awestruck','delighted'].includes(mood);
    const base = c.globalAlpha;
    // A little bloom around each mark, without per-frame GPU blur filters.
    function stroke(weights) {
      for (const w of weights) {
        c.globalAlpha = base*(w>2 ? .09 : w>1 ? .25 : 1);
        c.lineWidth = w*line; c.stroke();
      }
      c.globalAlpha=base;
    }
    c.fillStyle = c.strokeStyle = '#fffdfd';
    if(['grateful','bashful','sheepish','embarrassed','playful','giggly','affectionate','touched'].includes(mood)){
      c.save();c.globalCompositeOperation='source-over';
      for(const side of [-1,1]){
        const y=16, x=wide*side;
        c.fillStyle='#ff8ccda8';c.beginPath();c.ellipse(x,y,14,6,-side*.16,0,TAU);c.fill();
        c.strokeStyle='#ffe1f5';c.lineWidth=2.6;
        for(let j=-1;j<=1;j++){c.beginPath();c.moveTo(x+6*j+1,y-2);c.lineTo(x+6*j-1,y+2);c.stroke()}
      }
      c.restore();
    }
    for (let i=0; i<2; i++) {
      const sign = i ? 1 : -1, iris = p[i]*s.blink*(style==='gentle' ? .74 : 1);
      c.save();
      c.translate(sign*wide,-2 - (['confused','skeptical','intrigued','analytical','puzzled'].includes(mood) ? sign*4 : 0));
      c.rotate(-sign*p[7]);
      if (iris<.20) {
        const arch = abs(p[i+2])>.04 ? p[i+2]*100 : 3;
        const half = abs(arch)>15 ? 16.4 : 12.5;
        c.beginPath();
        c.moveTo(-half,-arch*.43);
        c.quadraticCurveTo(0,arch*1.15,half,-arch*.43);
        stroke(small ? [1] : [3.6,1.65,1]);
      } else if(mood==='affectionate'&&iris>.55){
        c.beginPath();c.moveTo(0,12);
        c.bezierCurveTo(-28,-3,-8,-20,0,-7);c.bezierCurveTo(8,-20,28,-3,0,12);c.fill();
      } else if(mood==='awestruck'||mood==='delighted'){
        spark(c,0,0,18,'#ffe5ff');
      } else {
        const xrad=eyeX+(1-iris)*2.8, yrad=eyeY*iris;
        if (!small) {
          for(const d of [9.5,4.7,2]) {
            c.globalAlpha = base*(d>5 ? .048 : d>3 ? .105 : .23);
            c.beginPath(); c.ellipse(0,0,xrad+d,yrad+d,0,0,TAU); c.fill();
          }
          c.globalAlpha = base;
        }
        c.beginPath(); c.ellipse(0,0,xrad,yrad,0,0,TAU); c.fill();
        if (sparkle && !small) spark(c,0,0,20,'#ffffff',.98);
      }
      c.restore();
    }
    if(abs(p[7])>.18&&r>16){
      c.globalAlpha=base*clamp((abs(p[7])-.18)*5,0,.95);
      c.lineWidth=line*.85;
      for(const sign of [-1,1]){
        const offset=['confused','skeptical','analytical'].includes(mood)?sign*6:0;
        c.beginPath();c.moveTo(sign*(wide-10),-23+offset+p[7]*13);
        c.lineTo(sign*(wide+10),-23+offset-p[7]*13);c.stroke();
      }
      c.globalAlpha=base;
    }
    if(['tearful','touched','sad','nervous','anxious','sheepish'].includes(mood)){
      const stress=['nervous','anxious','sheepish'].includes(mood);
      for(const side of (mood==='tearful'?[-1,1]:[1])){
        c.save();c.translate(side*(stress?62:wide+4),stress?-18:18+2*sin(s.time*2));
        c.fillStyle='#a4edff';c.beginPath();c.moveTo(0,-5);c.bezierCurveTo(-16,15,16,15,0,-5);c.fill();c.restore();
      }
    }
    c.translate(mood==='pensive'?-8:mood==='skeptical'?6:0,16);
    const width = p[5]*50, arch = p[4]*100;
    c.beginPath();
    if(['joyful','triumphant','eager','giggly'].includes(mood)){
      c.moveTo(-width,-3);c.quadraticCurveTo(0,1,width,-3);c.bezierCurveTo(width*.67,18,-width*.67,18,-width,-3);
    }else if(['hesitant','uneasy','embarrassed','anxious'].includes(mood)){
      c.moveTo(-width,0);c.bezierCurveTo(-width*.56,-11,width*.5,10,width,-1);
    }else if(['playful','bashful','grateful','dreamy'].includes(mood)){
      c.moveTo(-width,0);c.quadraticCurveTo(-width*.55,11,0,1);c.quadraticCurveTo(width*.55,11,width,0);
    }else if(['confident','amused','proud','sheepish'].includes(mood)){
      c.moveTo(-width,2);c.quadraticCurveTo(width*.38,8,width,-6);
    }else if (p[6]>.035 && s.current!=='overwhelmed') {
      c.ellipse(0,arch*.24,width,p[6]*62,0,0,TAU);
    } else if (s.current==='overwhelmed') {
      c.moveTo(-width,0);
      c.bezierCurveTo(-width*.5,-9,width*.5,9,width,0);
    } else {
      c.moveTo(-width,-arch*.23);
      c.quadraticCurveTo(0,arch*.70,width,-arch*.23);
    }
    stroke(small ? [1] : [2.7,1.33,1]);
    c.restore();
  }

  // Retain the original coloured cores. Their long, frozen outer rays are
  // excluded at draw time. Halo light and orbital dust have independent motion.
  const cache=new Map();
  function textured(s){
    if(s.texture)return s.texture;
    if(cache.has(s.textureKey))return s.texture=cache.get(s.textureKey);
    const img=s.b.img;
    if(!img.naturalWidth)return null;
    const [x,y,r]=geometry[s.key],core=document.createElement('canvas');
    core.width=core.height=256;
    const p=core.getContext('2d');
    p.beginPath();p.arc(128,128,126.5,0,TAU);p.clip();
    if(abs(s.tint)>.1)p.filter='hue-rotate('+s.tint+'deg)';
    p.drawImage(img,x-r,y-r,2*r,2*r,0,0,256,256);p.filter='none';
    const wash=p.createRadialGradient(124,128,12,128,128,129);
    wash.addColorStop(0,s.color+'4b');wash.addColorStop(.58,s.color+'50');
    wash.addColorStop(.88,s.color+'5d');wash.addColorStop(1,'#fffaff85');
    p.globalCompositeOperation='screen';p.fillStyle=wash;p.fillRect(0,0,256,256);
    const light=document.createElement('canvas');light.width=light.height=320;
    const q=light.getContext('2d'),g=q.createRadialGradient(160,160,0,160,160,160);
    for(const [loc,alpha] of [[0,'00'],[.38,'33'],[.415,'b2'],[.45,'6d'],[.52,'36'],[.66,'16'],[.84,'05'],[1,'00']])g.addColorStop(loc,s.color+alpha);
    q.fillStyle=g;q.fillRect(0,0,320,320);
    const star=document.createElement('canvas');star.width=star.height=64;
    const ctx=star.getContext('2d'),a=ctx.createRadialGradient(32,32,0,32,32,32);
    for(const [at,col] of [[0,'#ffffff'],[.10,'#fffaff'],[.2,s.color+'bd'],[.4,s.color+'51'],[.69,s.color+'12'],[1,s.color+'00']])a.addColorStop(at,col);
    ctx.fillStyle=a;ctx.fillRect(0,0,64,64);
    if(cache.size>=24)cache.delete(cache.keys().next().value);
    s.texture={core,light,star};cache.set(s.textureKey,s.texture);return s.texture;
  }
  function orbit(c,s,r,u,front,opt,small){
    const sage=s.key==='sage'&&s.energy==='natural', base=c.globalAlpha;
    const a=r*(sage?1.97:2.37),b=r*(sage?.50:.65);
    c.save();c.rotate((sage?-.385:-.399)+.027*sin(u*.78));
    const ink=sage?'#ffe5a7':s.color;
    for(const [width,alpha,color] of [[.17,.14,ink],[.075,.26,ink],[.023,.69,sage?'#fff1b9':'#fff8ff']]){
      c.lineWidth=max(.55,width*r);c.strokeStyle=color;c.globalAlpha=base*alpha;
      c.beginPath();c.ellipse(0,0,a,b,0,front?0:PI,front?PI:TAU);c.stroke();
    }
    const n=small?0:round((opt.quality==='low'?24:70)*min(opt.particles,1.5));
    for(let i=0;i<n;i++){
      const p=s.dots[i],t=p.angle+u*(.71+.14*p.rate);
      if((sin(t)>=0)!==front)continue;
      const tR=1+.084*(p.r-.5);
      const x=a*tR*cos(t),y=b*tR*sin(t)+sin(p.phase)*r*.045;
      const w=.55+.52*p.size*r/53;
      c.globalAlpha=base*min(1,.61+.34*sin(u*2.1+p.phase));c.fillStyle=i%3?'#fffaff':ink;
      c.beginPath();c.arc(x,y,w,0,TAU);c.fill();
    }
    if(!small&&opt.particles>0){
      for(let j=0;j<2;j++){
        const phase=(u*(j?.79:1.25)+j*3.4)%TAU;
        if((sin(phase)>=0)!==front)continue;
        const x=a*cos(phase),y=b*sin(phase),sz=r*(j?.16:.285);
        c.globalAlpha=base*.93;c.drawImage(s.texture.star,x-sz,y-sz,2*sz,2*sz);
      }
    }
    c.restore();
  }

  function dust(c,s,r,u,opt,small){
    const e=s.energy,k=s.key,base=c.globalAlpha;
    const comet=e==='comet'||e==='natural'&&(k==='orion'||k==='echo');
    const warm=e==='embers'||e==='natural'&&k==='sol';
    const n=round((small?5:opt.quality==='low'?11:29)*min(2,opt.particles));
    for(let i=0;i<n;i++){
      const p=s.dots[i],q=(p.r+.24*u*p.rate)%1,fade=sin(q*PI);
      let a=p.angle+u*p.rate*.8,d=1.06+q*(warm?.68:.82);
      if(comet&&i%3){
        a=s.b.tail+.23*sin(q*4+u*.72)+.38*(p.r-.5);
        d=1+q*1.65;
      }
      const x=r*cos(a)*d,y=r*sin(a)*d-(warm?.38*r*q:0);
      const sz=max(.55,p.size*r*.023);
      c.globalAlpha=base*min(1,fade*(.60+.34*sin(u*2.1+p.phase))*s.glow);
      c.fillStyle=i%3?s.color:'#fffaff';c.beginPath();c.arc(x,y,sz,0,TAU);c.fill();
      if(!small&&i%7===3){const l=sz*6;c.drawImage(s.texture.star,x-l,y-l,2*l,2*l)}
    }
    c.globalAlpha=base;
    if(!small&&opt.particles>0&&(k==='lyra'||k==='echo'||warm)){
      const n=warm?4:k==='lyra'?3:2;
      for(let j=0;j<n;j++){
        const angle=j*TAU/n+u*(warm?.25:.48)+.31*sin(u*.64+j);
        const d=r*(1.43+.13*sin(u+2*j)),x=d*cos(angle),y=d*sin(angle);
        const z=r*(.18+.07*cos(u*1.6+j*2));
        c.drawImage(s.texture.star,x-z,y-z,z*2,z*2);
        if(k==='lyra')spark(c,x,y,z*.79,'#ffc5ef',.78);
      }
    }
  }
  function activityLevel(a,now=Date.now()/1000){
    if(a.status!=='working'||!a.workTimes?.length)return 0;
    let sum=0;
    for(const t of a.workTimes){
      const age=now-t;
      if(age<0||age>=65)continue;
      const rise=min(1,age/.75),fall=clamp((65-age)/50,0,1);
      sum+=rise*rise*(3-2*rise)*fall*fall*(3-2*fall);
    }
    return clamp((sum-.64)/3.1,0,1);
  }
  function flares(c,s,r,u,power,tex,opt){
    if(power<.012||r<9)return;
    const n=opt.quality==='low'||r<22?11:21,base=c.globalAlpha;
    c.save();
    c.scale(r,r);
    const size=2.3+1.1*power;
    c.globalAlpha=base*power*.56;
    c.drawImage(tex.light,-size,-size,2*size,2*size);
    c.rotate(s.phase+u*.095);
    const tint=c.createLinearGradient(.83,0,1.48+power*.88,0);
    tint.addColorStop(0,'#fffaff');tint.addColorStop(.25,s.color);tint.addColorStop(1,'transparent');
    for(let i=0;i<n;i++){
      const phi=i*7.31+s.phase,cycle=.5+.5*sin(u*(1.45+.45*sin(phi))+phi);
      const length=.18+power*(.54+.62*cycle+.29*cos(3.7*phi+u*.49));
      const w=.05+.09*cycle;
      const curl=power*.32*sin(1.78*u+phi);
      c.save();c.rotate(i*TAU/n+.054*sin(phi+u));
      c.beginPath();c.moveTo(.89,-w);
      c.bezierCurveTo(1.05+length*.28,-w*.83,1+.55*length,curl-w*.23,1+length,curl*.48);
      c.bezierCurveTo(1+.6*length,curl+w*.53,1+.14*length,w*.64,.91,w);
      c.globalAlpha=base*power*(.26+.41*cycle);c.fillStyle=tint;c.fill();
      c.beginPath();c.moveTo(.92,-w*.56);
      c.bezierCurveTo(1+length*.22,-w*.81,1+length*.52,curl,1+length,curl*.48);
      c.strokeStyle=tint;c.lineWidth=.017;
      c.globalAlpha=base*power*(.44+.51*cycle);c.stroke();
      c.restore();
    }
    c.restore();
  }
  function render(c,s,x,y,r,opt,portrait=false){
    const tex=textured(s);if(!tex||r<.1)return;
    const small=r<19,u=s.time+s.phase,rr=r*s.scale;
    const energy=s.energy,quiet=energy==='quiet';
    const hasRing=energy==='rings'||energy==='natural'&&['astra','sage'].includes(s.key);
    c.save();c.translate(x,y);c.rotate(s.roll);
    const base=c.globalAlpha;
    c.globalCompositeOperation='lighter';
    const pulse=quiet?1:1+.026*sin(u*1.39);
    const spread=rr*2.40*pulse;
    c.globalAlpha=base*min(1,s.glow*(quiet?.38:.92));
    c.drawImage(tex.light,-spread,-spread,2*spread,2*spread);
    c.globalAlpha=base;
    if(!portrait&&!quiet&&!opt.reduced&&opt.intensity>0&&opt.speed>0){
      flares(c,s,rr,u,activityLevel(s.a)*min(1,opt.intensity),tex,opt);
    }
    if(!quiet){
      dust(c,s,rr,u,opt,small);
      if(hasRing)orbit(c,s,rr,u,false,opt,small);
      if(energy==='halo'){
        c.save();c.rotate(-.18+.1*sin(u));c.strokeStyle=s.color;c.lineWidth=max(.75,rr*.033);
        c.beginPath();c.ellipse(0,-1.28*rr,.79*rr,.19*rr,0,0,TAU);c.stroke();c.restore();
      }
    }
    c.globalCompositeOperation='source-over';
    c.drawImage(tex.core,-rr,-rr,rr*2,rr*2);
    c.globalCompositeOperation='lighter';
    // Small pools of light follow the silhouette, no fixed spokes or spikes.
    if(!quiet&&!small){
      const n=s.key==='sol'?5:3;
      for(let j=0;j<n;j++){
        const a=u*(.45+.07*j)+TAU*j/n,sz=rr*(.46+.09*sin(1.34*u+j));
        const cx=rr*cos(a),cy=rr*sin(a);
        c.globalAlpha=base*min(.86,(.44+.15*sin(u+j))*s.glow);
        c.drawImage(tex.star,cx-sz,cy-sz,sz*2,sz*2);
      }
    }
    c.globalAlpha=base;
    c.beginPath();c.arc(0,0,rr*.985,0,TAU);c.strokeStyle=s.color;c.lineWidth=max(.72,rr*.022);c.stroke();
    if(hasRing)orbit(c,s,rr,u,true,opt,small);
    c.globalCompositeOperation='source-over';
    face(c,s,rr,small,portrait);
    c.restore();
  }

  function avatar(c,s,w,h,opt) {
    const big=h/opt.zoomUI>96;
    let r=min(w/(big?4.38:3.13), h/(big?3.0:3.1));
    let x=w*.5,y=h*(big?.59:.53);
    if(s.key==='orion')x+=r*.06;
    if(s.key==='echo')x-=r*.06;
    if (s.key==='astra') { r*=big?.96:.9; }
    if (s.key==='sage' && !big) {x+=r*.19; r*=.92; }
    if (big) { x+=s.x*.39; y+=s.y*.5; }
    render(c,s,x,y,r,opt,true);
  }

  // Unscaled source-pixel registration points: core centre x, centre y, radius.
  const geometry = {
    astra:[283,300,92], lyra:[242,278,85], orion:[328,298,80],
    sage:[288,261,96], sol:[255,272,87], echo:[190,274,88]
  };

  // One compact outline for both the text labels and the universe canvas.
  const marks=new Map();
  function moodMark(mood) {
    if(marks.has(mood))return marks.get(mood);
    const p=poses[mood]||poses.neutral;
    let d='M22.35 12A10.35 10.35 0 1 1 1.65 12A10.35 10.35 0 1 1 22.35 12';
    for(let i=0;i<2;i++){
      const x=i?15.9:8.1,s=i?1:-1;
      if(mood==='affectionate')d+='M'+x+' 11.5c-4-2.1-1-4.4 0-2.5c1-1.9 4 .4 0 2.5Z';
      else if(['awestruck','delighted','inspired','hopeful'].includes(mood))d+='M'+x+' 8v3.3m-1.5-1.65h3';
      else if(p[i]<.21)d+='M'+(x-1.55)+' 10q1.55 '+(p[i+2]*11)+' 3.1 0';
      else d+='M'+x+' 9.55v'+Math.max(.1,p[i]*1.1);
      if(Math.abs(p[7])>.185)d+='M'+(x-1.5)+' '+(7.25+p[7]*s*2.4)+'l3 '+(-4.8*p[7]*s);
    }
    const curve=Math.max(-3.15,Math.min(3.25,p[4]*15)),w=Math.min(4.2,Math.max(2.7,p[5]*14));
    if(['joyful','giggly','triumphant','eager'].includes(mood))d+='M8 14.3h8q-4 7.5-8 0Z';
    else if(p[6]>.035)d+='M13.7 15.55a1.7 1.65 0 1 1-3.4 0a1.7 1.65 0 1 1 3.4 0';
    else d+='M'+(12-w)+' '+(15.65-curve*.42)+'q'+w+' '+(curve*1.65)+' '+(2*w)+' 0';
    if(['tearful','touched','sad','nervous','anxious','sheepish'].includes(mood))d+='M18 12.6l.16 .75';
    const mark={d,path:new Path2D(d)};marks.set(mood,mark);return mark;
  }
  window.StellarArt = {create,assign,tick,render,avatar,spark,random,hash,poses,bodies,geometry,moodMark,activityLevel};
})();
