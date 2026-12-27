/* Canvas-only gestures. The caller owns timing, opacity and reduced motion. */
window.StarReactions=(()=>{
  'use strict';
  const {sin,cos,PI,min,max}=Math,turn=2*PI;
  const ease=t=>{t=max(0,min(1,t));return t*t*(3-2*t)};
  const paths=new Map();
  function shape(c,d,fill,stroke,width=3){
    if(!paths.has(d))paths.set(d,new Path2D(d));
    const p=paths.get(d);
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p)}
  }
  function circle(c,x,y,r,fill){
    c.beginPath();c.arc(x,y,r,0,turn);c.fillStyle=fill;c.fill();
  }
  function gradient(c,y1,y2,...stops){
    const g=c.createLinearGradient(0,y1,0,y2);
    stops.forEach((t,i)=>g.addColorStop(i/(stops.length-1),t));
    return g;
  }
  function glint(c,x,y,size,tint='#fffce3'){
    c.save();c.translate(x,y);c.scale(size,size);
    shape(c,'M0 -1.2Q.12 -.12 1 0Q.12 .12 0 1.2Q-.12 .12 -1 0Q-.12 -.12 0 -1.2Z',tint);
    c.restore();
  }
  const star='M0 -30 9 -10 31 -9 14 6 19 28 0 16 -19 28 -14 6 -31 -9 -9 -10Z';
  const gold='#ffda72',white='#fffdf7';

  function cheer(c,u,color){
    const palette=[gold,'#74f4dd','#ff8ebd',color,'#86c9ff'];
    for(let i=0;i<40;i++){
      const p=(u*1.2+i*.137)%1,side=i%2?-1:1;
      const arc=4*p*(1-p);
      const y=42+38*p-(119+98*(.5+.5*sin(i*8.2)))*arc;
      const x=side*(109+22*sin(i*3.37+p*7)-86*ease((-y-50)/80)+42*p);
      c.save();c.globalAlpha*=ease(p*8)*ease((1-p)*5);
      c.translate(x,y);c.rotate(i+10*p);
      const tint=palette[i%palette.length];
      if(i%4===0)glint(c,0,0,9,tint);
      else if(i%4===1)shape(c,'M0 -14Q13 -6 0 0T2 14',null,tint,4);
      else {c.fillStyle=tint;c.fillRect(-4,-8,8,4+12*Math.abs(cos(p*16+i)))}
      c.restore();
    }
  }

  function blanket(c,u,color){
    const tuck=ease(u*3);
    c.translate(0,36*(1-tuck)+2*sin(u*turn*2));
    const fabric='M-102 49Q-22 79 102 45Q98 103 72 108Q0 119 -70 109Q-96 106 -102 49Z';
    shape(c,fabric,gradient(c,45,117,'#5541ad','#9f84eb','#50368c'),'#c8baff');
    c.save();c.clip(paths.get(fabric));
    for(let i=-3;i<4;i++){
      c.save();c.translate(i*34,0);
      shape(c,'M-18 51 38 115M18 51 -38 115',null,'#efdbff55',2);
      glint(c,0,91+i%2*6,7,i%2?gold:white);
      c.restore();
    }
    c.restore();
    shape(c,'M-105 44Q-20 70 103 41L104 63Q-15 91 -105 65Z',
      gradient(c,45,70,'#fff8ff','#e4ceff'),white,2);
    c.setLineDash([4,6]);
    shape(c,'M-100 56Q-15 80 99 54',null,'#a172d2',2);c.setLineDash([]);
    for(let i=0;i<3;i++){
      const p=(u+i/3)%1;
      c.save();c.translate(75+48*p,-62-76*p);c.rotate(-.2);
      c.globalAlpha*=sin(PI*p);c.scale(.8+p,.8+p);
      shape(c,'M-9 -9H9L-9 9H9',null,i%2?color:white,4);
      c.restore();
    }
  }

  function cocoa(c,u){
    c.translate(109,38-13*ease(u*4)+4*sin(turn*u));
    c.rotate(.06*sin(turn*u));
    shape(c,'M30 -17C73 -33 73 24 31 19',null,'#ffeada',12);
    shape(c,'M-37 -24Q-38 40 -15 40H14Q38 40 37 -24Z',
      gradient(c,-24,40,'#ffb2b8','#f37a90','#a43266'),'#ffdfda');
    c.beginPath();c.ellipse(0,-24,37,10,0,0,turn);
    c.fillStyle='#784235';c.fill();c.strokeStyle='#fff4db';c.lineWidth=4;c.stroke();
    circle(c,-14,-28,7,'#fff4e5');circle(c,-2,-26,6,'#ffddd9');
    shape(c,'M0 23C-6 18 -20 7 -12 0Q-6 -5 0 2Q8 -6 14 1C19 9 6 19 0 23',white);
    for(let i=0;i<3;i++){
      const p=(u*1.5+i/3)%1;
      c.save();c.globalAlpha*=sin(PI*p);c.translate((i-1)*17+5*sin(8*p),-39-55*p);
      shape(c,'M0 0C14 -10 -11 -17 2 -27',null,'#ffe4cc',4);c.restore();
    }
  }

  function medal(c,u){
    c.translate(-104,-73-19*(1-ease(u*4))+3*sin(turn*2*u));
    c.rotate(.16+.16*sin(2*turn*u));
    for(const s of [-1,1]){
      c.save();c.scale(s,1);
      shape(c,'M0 12 25 11 38 76 20 62 7 77Z','#ed507b','#ffabc6');
      shape(c,'M16 29 22 58',null,'#fff4d4',4);c.restore();
    }
    circle(c,0,0,43,'#fff7ac');
    circle(c,0,0,39,gradient(c,-39,39,'#ffbf47','#ffed93','#e88927'));
    circle(c,0,0,32,'#d4831e');
    c.rotate(.22*sin(turn*u));
    shape(c,star,gradient(c,-26,25,white,'#fffba8','#ffbd33'),'#fff1ac',2);
    glint(c,30*cos(turn*u),30*sin(turn*u),12);
    glint(c,-39,-30,8+4*cos(3*u*turn));
  }

  function wish(c,u,color){
    const x=158-316*ease(u),y=-138+.0023*x*x;
    c.translate(x,y);c.rotate(.004*x);
    for(let i=0;i<3;i++){
      const len=70+i*29,tint=[color,'#ffb5cc',gold][i];
      const beam=c.createLinearGradient(0,0,len,0);
      beam.addColorStop(0,tint);beam.addColorStop(1,'transparent');
      c.strokeStyle=beam;c.lineWidth=9-i*2;
      c.beginPath();c.moveTo(0,0);
      c.quadraticCurveTo(len*.5,(i-1)*12,len,(i-1)*29+15);c.stroke();
    }
    for(let i=0;i<8;i++){
      const p=(u*2+i*.125)%1;
      glint(c,31+104*p,22*sin(i*7+p*5),7*(1-p),i%2?gold:white);
    }
    c.rotate(-turn*u);
    shape(c,star,gradient(c,-25,24,white,'#ffdc6c','#ffa749'),'#fff9e2');
    glint(c,-7,-5,9);
  }

  function splash(c,u){
    const rise=sin(PI*ease(u));
    for(const side of [-1,1]){
      c.save();c.scale(side,1);c.translate(98,68+19*(1-rise));
      c.rotate(.11*cos(turn*u));
      shape(c,'M-42 11Q-13 -11 -9 -44Q9 -41 6 -11Q38 -64 66 -48Q26 -30 16 5Q31 -6 60 -1Q32 26 -42 11Z',
        gradient(c,-40,14,'#cbffff','#56dafa','#3778ed'),'#c2fbff',2);
      for(let i=0;i<6;i++){
        const p=(u*1.42+i*.163+.08*side)%1;
        c.save();c.globalAlpha*=ease(p*8)*ease((1-p)*5);
        c.translate(8+(12+13*i)*p,-(99+24*(i%3))*4*p*(1-p));
        c.rotate(.2+(p-.5)*PI);
        const k=.6+.26*(i%3);c.scale(k,k);
        shape(c,'M0 14Q-17 -4 0 -14Q17 -4 0 14Z','#60dafa','#b6faff',2);
        circle(c,-2,-5,2,white);
        c.restore();
      }
      c.restore();
    }
    c.beginPath();c.ellipse(0,82,93+15*rise,14,0,0,turn);
    c.lineWidth=5;c.strokeStyle='#82e4ff';c.stroke();
  }

  function storm(c,u){
    c.translate(9*sin(turn*u),-116+4*cos(turn*u*2));
    for(let i=0;i<12;i++){
      const p=(u*3.2+i*.381)%1;
      c.save();c.translate((i%2?1:-1)*(45+(i%6)*9+31*p),3+p*98);
      c.globalAlpha*=sin(p*PI);shape(c,'M0 0 -4 13',null,'#8fd7ff',4);c.restore();
    }
    for(const s of [-1,1]){
      const flash=Math.pow(max(0,cos(turn*u*2+s*1.3)),4);
      c.save();c.scale(s,1);c.translate(63,4);c.globalAlpha*=.34+.66*flash;
      shape(c,'M-8 0H14L8 23 28 18 6 63 10 34 -7 39Z',gold,'#fffaba',2);c.restore();
    }
    shape(c,'M-69 12C-110 8 -98 -38 -64 -31C-61 -63 -21 -72 0 -47C19 -78 62 -60 56 -34C96 -44 105 7 72 11Q3 17 -69 12Z',
      gradient(c,-60,15,'#bfaeea','#705ba0','#3c345d'),'#d4c7ff',3);
    shape(c,'M-54 -30Q-43 -55 -20 -43M17 -43Q33 -53 43 -39',null,'#ede6ff',4);
    shape(c,'M-23 -25 -9 -18M23 -25 9 -18M-10 0Q0 -10 10 0',null,'#201437',5);
  }

  function freeze(c,u){
    const crystal=gradient(c,-125,130,'#a2e5ff',white,'#92fcfe','#5ca7fb');
    c.rotate(.34*u);
    for(let i=0;i<12;i++){
      const p=ease(u*4-i*.08);
      c.rotate(turn/12);
      if(!p)continue;
      c.save();c.translate(0,-105);c.scale(1,p);
      shape(c,'M-29 6 -11 -7 -3 -33 11 -10 29 6 0 12Z','#7acaef7a',crystal,2.8);
      shape(c,'M-3 -33 0 11 -11 -7Z','#d9ffffa0');
      c.restore();
    }
    for(let i=0;i<5;i++){
      const a=PI*(.04+.225*i),d=146+8*sin(i+turn*u);
      c.save();c.translate(cos(a)*d,-sin(a)*d);c.rotate(u*2+i);
      for(let j=0;j<6;j++){
        c.rotate(turn/6);
        shape(c,'M0 0V-21M-6 -15 0 -10 6 -15',null,'#c2faff',3.2);
      }
      c.restore();
    }
    glint(c,106*cos(turn*u),106*sin(turn*u),15);
  }

  function boo(c,u,color){
    const pop=ease(u*5);
    c.translate(-126-8*sin(turn*u),-58*pop+15*sin(turn*u*2));
    c.rotate(.17+.14*sin(turn*u*2));
    c.scale(.5+.5*pop,.5+.5*pop);
    shape(c,'M-34 -11Q-37 -50 0 -51Q33 -52 35 -15Q55 -30 52 -12Q49 1 37 6L43 45Q31 29 18 46Q4 56 -4 42Q-14 30 -27 46L-42 52Q-33 28 -36 4Q-52 -1 -54 -14Q-55 -27 -34 -11Z',
      gradient(c,-51,54,white,'#d8d4ff','#9b82d6'),white);
    for(const s of [-1,1]){
      c.beginPath();c.ellipse(13*s,-16,5,8,0,0,turn);c.fillStyle='#352953';c.fill();
      circle(c,13*s-1,-19,1.8,white);circle(c,22*s,-4,4,'#ffaabb');
    }
    c.beginPath();c.ellipse(0,4,6,7+3*sin(turn*u*3),0,0,turn);c.fillStyle='#503466';c.fill();
    c.rotate(.12*sin(4*turn*u));shape(c,'M17 -68 20 -89M30 -61 47 -77M37 -50 59 -56',null,color,6);
  }

  function gust(c,u){
    for(let i=0;i<6;i++){
      const p=(u*1.8+i*.17)%1,side=i%2?-1:1;
      c.save();c.globalAlpha*=sin(p*PI);
      c.translate(350*p-142,side*(92+19*(i%3))+8*sin(turn*p+i));
      c.scale(1,side);
      shape(c,'M-102 9Q-60 15 -19 6C48 -8 6 -59 -13 -30Q-17 -20 -6 -16',null,i%3?'#b0ecff':'#b3ceff',4.4);
      shape(c,'M-65 21Q-38 23 -11 15',null,'#e5fbff',2.5);
      c.translate(29,-17);c.rotate(i+p*turn*1.4);
      shape(c,'M-18 0Q-2 -22 17 0Q2 19 -18 0Z',i%2?'#f8bf60':'#8aedcf');
      shape(c,'M-20 0H9',null,'#fff8c7',1.7);c.restore();
    }
  }

  function flick(c,u){
    // A tiny glove snaps forward, then the impact travels to the far edge.
    const p=u*2%1,hit=ease(p/.23)-ease((p-.24)/.31);
    const recoil=ease((p-.2)/.16)*(1-ease((p-.38)/.55));
    c.save();c.translate(149-27*hit,-9-9*hit);c.rotate(.14-.2*hit);
    shape(c,'M19 -19Q6 -51 -10 -28L-16 -20Q-36 -13 -24 -1Q-31 8 -21 15Q-18 26 -3 25L19 22Z',
      gradient(c,-25,25,white,'#c395ff'),'#fff4ff',2.8);
    c.save();c.translate(0,-10);c.rotate((1-hit)*1.08);
    shape(c,'M0 0H-30C-43 0 -43 -15 -31 -15H-3','#f2dcff','#fffaff',3);c.restore();
    shape(c,'M-21 3H-10M-18 14H-8',null,'#8a5cd0',3);
    shape(c,'M14 -25H30V25H14Z','#9562de','#e9cdff');glint(c,22,0,7);
    c.restore();
    c.save();c.globalAlpha*=hit;
    c.translate(89,-36);c.rotate(.22+p);
    shape(c,'M0 -34 6 -10 24 -23 12 -2 32 8 9 10 11 31 -4 14 -24 24 -14 4 -34 -5 -9 -12Z',gold,white);
    c.restore();
    c.save();c.globalAlpha*=recoil;
    for(let i=0;i<3;i++){
      c.beginPath();c.arc(-12*recoil,-5,104+i*16,PI-.45,PI+.45);
      c.strokeStyle=i===0?white:'#ffb26c';c.lineWidth=6-i;c.stroke();
    }
    c.restore();
  }

  const effects={cheer,blanket,cocoa,medal,wish,splash,storm,freeze,boo,gust,flick};
  function paint(c,kind,r,u,color){
    if(!Object.hasOwn(effects,kind)||!(r>0))return;
    c.save();
    c.scale(r/100,r/100);c.shadowBlur=0;c.lineCap='round';c.lineJoin='round';
    effects[kind](c,u,color);
    c.restore();
  }
  return {paint,has:kind=>Object.hasOwn(effects,kind)};
})();
