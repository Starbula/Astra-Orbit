/* One-shot play effects. The gesture layer controls duration, fade and motion. */
window.StarPlay=(()=>{
  'use strict';
  const options={
    kite:['Fly a kite','delighted','M14 2 5 7l4 9 10-4ZM5 7l14 5M14 2 9 16q-2 7-7 3m4-2 3 4'],
    balloon:['Balloon','joyful','M12 2a6 7 0 1 1-.1 14A6 7 0 1 1 12 2Zm0 14-2 2h4l-2-2q4 5-2 6M9 8q0-2 2-3'],
    pinwheel:['Pinwheel','curious','M12 12V2q8 0 0 10h10q0 8-10 0v10q-8 0 0-10H2q0-8 10 0Zm2 3 6 6'],
    fireflies:['Fireflies','awestruck','M8 9a4 4 0 1 1-.1 8A4 4 0 1 1 8 9Zm0 0Q0-1 2 9q1 3 6 0Q19-1 14 8L9 9M18 12v8m-4-4h8M6 20v1'],
    glider:['Paper plane','excited','M2 10 22 3l-6 18-5-6-4 4v-6ZM7 13 22 3 11 15'],
    butterfly:['Butterfly','bashful','M12 12C2-4-1 11 6 13c-8 9 6 8 6-1 0 9 14 10 6 1 7-2 4-17-6-1ZM9 3l3 5 3-5M12 8v9'],
    juggle:['Juggle','playful','M12 2a3 3 0 1 1-.1 6A3 3 0 1 1 12 2ZM5 11a3 3 0 1 1-.1 6A3 3 0 1 1 5 11Zm14 0a3 3 0 1 1-.1 6A3 3 0 1 1 19 11ZM2 20q3 3 6 0m8 0q3 3 6 0'],
    rainbow:['Rainbow','inspired','M2 17a10 10 0 0 1 20 0M5 17a7 7 0 0 1 14 0M8 17a4 4 0 0 1 8 0'],
    rabbit:['Hat trick','astonished','M8 11C1-2 11 0 12 9 13 0 23-2 16 11M2 13h20M5 13l2 8h10l2-8M6 17h12']
  };
  const {PI,cos,sin,min,max}=Math,turn=PI*2;
  const gold='#ffdf7b',pink='#ff91b4',mint='#75f7d4',sky='#81caff',white='#fff9fa',ink='#362553';
  function shape(c,d,fill,stroke,width=3){
    const path=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(path)}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(path)}
  }
  function oval(c,x,y,rx,ry,fill){
    c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,turn);c.fill();
  }
  function mote(c,x,y,size,tint){
    c.save();c.translate(x,y);c.scale(size,size);
    shape(c,'M0 -1 Q.12 -.11 .86 0 Q.12 .11 0 1 Q-.12 .11 -.86 0 Q-.12 -.11 0 -1',tint);
    c.restore();
  }
  function kite(c,u,color){
    c.translate(124+19*sin(turn*u),-129+16*cos(turn*u*2));c.rotate(.39+.22*sin(turn*u));
    c.beginPath();c.moveTo(0,39);
    for(let i=1;i<=12;i++){
      const x=11*sin(i*.63-u*12),y=39+i*6;
      c.lineTo(x,y);

    }
    c.strokeStyle=white;c.lineWidth=2;c.stroke();
    for(const i of [4,8,12])oval(c,11*sin(i*.63-u*12),39+i*6,9,4,i===8?gold:mint);
    shape(c,'M0 -37L31 -8 0 40 -31 -8Z',pink,white,3);
    shape(c,'M0 -37V-8H-31ZM0 40V-8H31Z',color,white,2);
    mote(c,0,-8,10,white);
  }
  function balloon(c,u,color){
    for(const [k,tint] of [[-1,color],[1,pink],[0,mint]]){
      const y=k?-45:-93,x=26*k+sin(u*9+k)*7;
      c.save();c.translate(-125,9-44*u);c.rotate(.06*sin(turn*u));
      c.strokeStyle='#f8e7ffcb';c.lineWidth=2;c.beginPath();c.moveTo(9,23);
      c.quadraticCurveTo(13+sin(u*8)*10,-12,x,y+16);c.stroke();
      c.translate(x,y);oval(c,0,0,24,30,tint);
      shape(c,'M0 27L-5 35H5Z',tint);shape(c,'M-14 -9Q-12 -17 -5 -19',null,white,5);c.restore();
    }
  }
  function pinwheel(c,u,color){
    c.translate(113,-63);c.rotate(.16);
    shape(c,'M0 0V93',null,gold,7);c.rotate(turn*(u*3-u*u));
    for(const hue of [pink,mint,gold,sky,color]){
      c.rotate(turn/5);shape(c,'M0 0Q-22 -22 -7 -49L21 -29Z',hue,white,1.8);
      shape(c,'M0 0L-7 -49L21 -29Z','#fff6');
    }
    oval(c,0,0,8,8,white);oval(c,0,0,5,5,gold);
  }
  function fireflies(c,u){
    for(let i=0;i<11;i++){
      const a=PI*1.27*((i*7%11)+.5)/11+PI*.87+.09*sin(u*10+i),dist=119+19*sin(11*u+5*i);
      c.save();c.translate(dist*cos(a),dist*sin(a));c.rotate(.33*sin(i+u*16));
      const r=19+7*cos(i+u*14),g=c.createRadialGradient(0,0,2,0,0,r);
      g.addColorStop(0,'#f7ff93dc');g.addColorStop(1,'#cafc7e00');oval(c,0,0,r,r,g);
      oval(c,0,1,5,7,gold);oval(c,0,-5,4,4,ink);
      for(const sign of [-1,1])oval(c,7*sign,-4,6,4+2*cos(u*51+i),'#e3fffacf');
      c.restore();
    }
  }
  function glider(c,u){
    const x=365*u-184,y=-125+52*cos(turn*u);
    c.setLineDash([6,9]);c.lineDashOffset=-u*24;
    shape(c,'M-184 -73Q0 -276 184 -73',null,'#c0eaffad',3);
    c.translate(x,y);c.rotate(-.55*sin(turn*u));
    shape(c,'M43 0L-39 -32 -21 0 -39 32Z',white,sky,2);
    shape(c,'M43 0L-21 0 -39 32Z','#a4ceff');
    shape(c,'M43 0L-21 0 -30 -10Z','#7894e6');
  }
  function butterfly(c,u,color){
    c.translate(-126*cos(u*PI),-63-68*sin(u*PI)+6*cos(u*18));
    c.rotate(.37*sin(u*turn));
    for(const sign of [-1,1]){
      c.save();c.scale(sign*(.72+.27*cos(u*38)),1);
      shape(c,'M1 3C45 -72 63 -11 23 3C50 35 6 39 1 3Z',color,white);
      shape(c,'M3 0Q19 -26 33 -21Q31 -5 3 0Z',pink);
      oval(c,17,14,6,7,gold);oval(c,31,-13,4,4,white);
      shape(c,'M1 -6Q8 -23 15 -19',null,white,2);c.restore();
    }
    oval(c,0,1,4,14,ink);
  }
  function juggle(c,u,color){
    const palette=[pink,mint,gold];
    for(let i=0;i<3;i++){
      const z=u*2+i/3,phase=z%1;
      const x=(Math.floor(z)%2?-1:1)*115*(2*phase-1),y=-65-92*4*phase*(1-phase);
      oval(c,x,y,16,16,white);oval(c,x,y,14,14,palette[i]);oval(c,x-4,y-6,5,4,white);
    }
    for(const sign of [-1,1]){
      c.save();c.translate(sign*118,-35+6*cos(u*turn*6));
      shape(c,'M-20 -9Q0 8 20 -9',null,color,7);c.restore();
    }
  }
  function rainbow(c,u,color){
    const bands=[pink,'#ffb782',gold,mint,sky,color];
    const reveal=min(1,u*3);
    bands.forEach((hue,i)=>{
      c.beginPath();c.arc(0,-7,151-i*8,PI,PI+PI*reveal);c.strokeStyle=hue;c.lineWidth=8;c.stroke();
    });
    for(const sign of [-1,1]){
      c.save();c.translate(sign*133,-4+6*cos(u*9+sign));
      oval(c,0,1,33,13,'#b4caff');
      for(let i=-1;i<=1;i++)oval(c,16*i,i===0?-12:-6,15,14,white);
      mote(c,-8,30,6+3*sin(u*11),gold);mote(c,14,23,6,white);c.restore();
    }
  }
  function rabbit(c,u,color){
    c.translate(-12,-91);c.rotate(-.1);
    const h=sin(min(1,max(0,(u-.16)*4))*PI/2);
    c.save();c.translate(0,-26);c.scale(h,h);
    for(const sign of [-1,1]){
      c.save();c.translate(sign*11,-42);c.rotate(sign*(.21+.1*sin(18*u)));
      oval(c,0,0,9,22,white);oval(c,0,0,4,16,pink);c.restore();
    }
    oval(c,0,-17,24,21,white);
    for(const sign of [-1,1])oval(c,9*sign,-18,3.2,4,ink);
    oval(c,0,-12,4,3,pink);c.restore();
    shape(c,'M-38 -32H38L30 10H-30Z',ink,color,4);
    shape(c,'M-33 -10H33L32 1H-32Z',pink);
    shape(c,'M-52 -33H52',null,'#bfa8fb',9);
    mote(c,0,-5,9,gold);
    for(const side of [-1,1])mote(c,side*46,-59,9+4*cos(u*turn*3+side),gold);
  }
  const effects={kite,balloon,pinwheel,fireflies,glider,butterfly,juggle,rainbow,rabbit};
  function paint(c,kind,r,u,color){
    if(!Object.hasOwn(effects,kind)||!(r>0))return;
    c.save();c.scale(r/100,r/100);c.lineJoin=c.lineCap='round';c.shadowBlur=0;
    effects[kind](c,u,color);c.restore();
  }
  return {options,paint,has:kind=>Object.hasOwn(options,kind)};
})();
