/* Toy theatre. All coordinates are in a star-local space with radius 100.
   Gesture timing, fading, hit tests and motion settings belong to the caller. */
window.StarToys=(()=>{
  'use strict';
  const options={
    robot:['Robot','intrigued','M4 7h16v13H4ZM12 3v4M9 12v1m6-1v1m-6 4h6M1 11v5m22-5v5'],
    teddy:['Teddy bear','affectionate','M5 8C-2 4 7-2 9 5h6c2-7 11-1 4 3a9 8 0 1 1-14 0ZM9 10v1m6-1v1M9 15q3-5 6 0-3 5-6 0Z'],
    train:['Toy train','excited','M2 4h10v13H2ZM5 7h4v4H5Zm7 3h8v7h-8m4-7V5h4m-16 12a3 3 0 1 0 6 0m4 0a3 3 0 1 0 6 0'],
    yoyo:['Yo-yo','playful','M11 7a7 7 0 1 1-.1 14A7 7 0 0 1 11 7Zm0 4a3 3 0 1 0 .1 6A3 3 0 0 0 11 11ZM17 11l4-9h-4'],
    blocks:['Build blocks','proud','M2 12h9v9H2ZM13 12h9v9h-9ZM7 2h10v9H7ZM5 18l2-3 2 3m6-2h5'],
    top:['Spinning top','curious','M4 11Q12 3 20 11L12 21ZM4 11q8 5 16 0M12 7V3M3 7q-4 6 2 10m16-9q4 5-2 10'],
    duck:['Rubber duck','giggly','M3 8l4-2a5 5 0 1 1 8 5q5 2 7-1 0 10-10 10Q1 20 7 11ZM11 6v1M10 14q3 4 7 0'],
    jack:['Jack-in-a-box','surprised','M3 13h18v9H3ZM7 13 2 6M12 9a4 4 0 1 1 .1-8A4 4 0 0 1 12 9Zm0 0v4m0 3v3m-2-1h4'],
    drum:['Toy drum','joyful','M3 10q9-4 18 0v9q-9 4-18 0ZM3 10q9 4 18 0M7 20l5-8 5 8M6 2l5 5m8-5-4 5'],
    hoops:['Ring toss','triumphant','M12 8v12M6 21h12M4 14a8 3 0 1 0 16 0 8 3 0 1 0-16 0ZM5 4a7 2 0 1 0 14 0 7 2 0 1 0-14 0'],
    marbles:['Marbles','absorbed','M12 2a5 5 0 1 0 .1 10A5 5 0 1 0 12 2ZM7 12a5 5 0 1 0 .1 10A5 5 0 1 0 7 12ZM17 12a5 5 0 1 0 .1 10A5 5 0 1 0 17 12Z'],
    racer:['Race car','delighted','M2 15V9h3l3-5h7l3 5 4 2v4ZM5 9h13M6 15a3 3 0 1 0 6 0m2 0a3 3 0 1 0 6 0']
  };
  const {PI,sin,cos,min,max,abs}=Math,tau=PI*2;
  const ink='#292044',cream='#fff5dc',gold='#ffd260',mint='#70efd8',red='#ff728c',blue='#81c3ff';
  const clamp=t=>min(1,max(0,t));
  function dot(c,x,y,r,h,b=r){
    c.fillStyle=h;c.beginPath();c.ellipse(x,y,r,b,0,0,tau);c.fill();
  }
  function box(c,x,y,w,h,tint,r=5){
    c.fillStyle=tint;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
  }
  function path(c,d,fill,line,width=3){
    const p=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke(p)}
  }
  function rod(c,x,y,a,b,tint,width=3){
    c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=tint;c.lineWidth=width;c.stroke();
  }
  function orb(c,x,y,r,tint){
    const g=c.createRadialGradient(x-r*.3,y-r*.4,r*.1,x,y,r);
    g.addColorStop(0,cream);g.addColorStop(.37,tint);g.addColorStop(1,'#614685');
    dot(c,x,y,r,g);dot(c,x-r*.3,y-r*.4,r*.2,'#fffffff0');
  }
  function wheels(c,u){
    for(const x of [-21,21]){
      dot(c,x,12,12,ink);dot(c,x,12,8,cream);dot(c,x,12,5,red);
      dot(c,x+4*cos(37*u),12+4*sin(37*u),2,cream);
    }
  }
  function robot(c,u,hue){
    c.translate(133,-52-14*abs(sin(12*u)));c.rotate(.16*sin(12*u));
    for(const k of [-1,1]){
      const y=-4+15*k*sin(20*u);
      rod(c,16*k,3,32*k,y,hue,7);dot(c,32*k,y,6,cream);
      box(c,9*k-6,17+4*k*cos(18*u),12,12,blue);
    }
    box(c,-17,-10,34,30,hue);box(c,-9,0,18,9,ink,2);
    dot(c,-4,4,2,mint);dot(c,4,4,2,red);
    rod(c,0,-35,0,-50,cream);dot(c,0,-51,6,gold);
    box(c,-25,-40,50,33,cream,9);box(c,-20,-35,40,23,ink,6);
    for(const k of [-1,1])dot(c,k*9,-23,4,mint,5);
  }
  function teddy(c,u){
    c.translate(-132,-52);c.rotate(.18*sin(13*u));
    const fur='#cb8056',snout='#ffd69a';
    dot(c,0,9,25,fur,29);dot(c,0,10,17,snout,20);
    for(const k of [-1,1]){
      dot(c,k*30,-2+7*k*cos(17*u),11,fur,15);dot(c,k*17,30,13,fur);dot(c,k*17,30,8,snout);
      dot(c,k*21,-44,13,fur);dot(c,k*21,-44,8,snout);
    }
    dot(c,0,-24,28,fur,25);dot(c,0,-15,15,snout,10);
    for(const k of [-1,1])dot(c,11*k,-28,3.7,ink);
    dot(c,0,-19,6,ink,4);path(c,'M-6 -13Q0 -7 6 -13',null,ink,2);
    path(c,'M0 25L-12 12C-22 1 -6 -5 0 5C6 -5 22 1 12 12Z',red,cream,1.8);
  }
  function train(c,u,hue){
    c.translate(-100+247*u,-125+4*sin(25*u));
    for(let i=0;i<2;i++){
      box(c,-107+32*i,-10,29,25,i?mint:hue);
      dot(c,-93+32*i,16,7,cream);dot(c,-93+32*i,16,3,ink);
    }
    rod(c,-47,5,-25,5,gold,6);box(c,-36,-40,38,47,red);box(c,-29,-32,24,18,ink,3);
    box(c,-42,-45,49,7,gold);box(c,11,-36,14,27,gold);box(c,6,-40,24,8,red);
    box(c,-3,-16,36,23,blue);box(c,-39,0,80,10,red);wheels(c,u);
    for(let i=0;i<4;i++){
      const f=(u*3+i/4)%1;c.save();c.globalAlpha*=1-f;
      dot(c,16-46*f,-50-29*f,6+8*f,cream);c.restore();
    }
  }
  function yoyo(c,u,hue){
    const y=-53+82*cos(14*u);
    rod(c,-126,-154,-126,y,cream,3);dot(c,-126,-154,6,gold);
    c.translate(-126,y);c.rotate(13*sin(14*u));
    dot(c,0,0,28,cream);dot(c,0,0,24,hue);
    path(c,'M-21 0A21 21 0 0 1 21 0Q0 -14 -21 0',mint);
    dot(c,0,0,10,ink);dot(c,0,0,5,gold);
  }
  function blocks(c,u,hue){
    const pieces=[[-38,0,red],[0,0,mint],[38,0,blue],[-19,-36,hue],[19,-36,gold],[0,-72,red]];
    pieces.forEach(([x,y,tint],i)=>{
      const t=clamp((u-i*.11)*5);if(!t)return;
      c.save();c.globalAlpha*=t;c.translate(x,y-100-64*(1-t*t));c.rotate((1-t)*1.2);
      box(c,-18,-18,36,36,cream);box(c,-15,-15,30,30,tint,3);
      if(i%3===0)path(c,'M-9 8 0 -10 9 8Z',cream);
      else if(i%3===1)dot(c,0,0,9,cream);
      else box(c,-8,-8,16,16,cream,1);
      c.restore();
    });
  }
  function top(c,u,hue){
    c.translate(-129+9*cos(u*15),-45);c.rotate(.22*sin(17*u));
    path(c,'M-32 -1Q0 -37 32 -1L0 36Z',hue,cream);
    rod(c,0,-35,0,-19,gold,8);dot(c,0,-3,32,mint,8);
    for(let i=0;i<3;i++){
      c.strokeStyle=gold;c.lineWidth=3;c.beginPath();
      const a=tau*i/3+u*18;c.ellipse(0,2,42,15,0,a,a+1.45);c.stroke();
    }
    dot(c,18*cos(u*29),-1,4,cream);
  }
  function duck(c,u){
    c.translate(132,-45+6*cos(u*14));c.rotate(.18*sin(u*15));
    dot(c,2,0,33,gold,22);dot(c,-13,-26,20,gold);dot(c,-18,-30,4,ink);
    path(c,'M-29 -28L-47 -22Q-37 -14 -26 -18Z','#ff9253');
    path(c,'M14 -9Q32 -8 37 -20Q43 11 20 12Z',gold);
    path(c,'M-8 -2Q11 6 24 -4Q15 25 -8 -2Z','#ffeeb2');
    for(const k of [0,1]){
      c.save();c.translate(8*sin(13*u+k),19+10*k);
      path(c,'M-36 0Q-27 9 -18 0T0 0T18 0T36 0',null,k?blue:mint,4);c.restore();
    }
  }
  function jack(c,u,hue){
    c.translate(-128,13);
    const f=clamp((u-.17)*6),h=(54+12*sin(u*24))*f;
    const coil=new Path2D();coil.moveTo(0,-17);
    for(let j=1;j<=9;j++)coil.lineTo(j%2?-10:10,-17-j*h/9);
    c.strokeStyle=cream;c.lineWidth=4;c.stroke(coil);
    if(f){
      c.save();c.translate(0,-21-h);c.scale(f,f);c.rotate(.22*sin(24*u));
      dot(c,0,-13,23,cream);dot(c,0,-10,6,red);
      for(const x of [-9,9])dot(c,x,-19,3,ink);
      path(c,'M-20 -26L0 -54 20 -26Z',hue);dot(c,0,-54,7,gold);c.restore();
    }
    box(c,-27,-18,54,49,red);box(c,-28,-15,56,10,gold);
    c.translate(-27,-18);c.rotate(-f*2.05);box(c,0,-8,54,10,blue);
  }
  function drum(c,u,hue){
    c.translate(0,-125+3*abs(sin(9*PI*u)));
    box(c,-46,-16,92,43,hue);
    for(let x=-44;x<40;x+=22){
      rod(c,x,-10,x+11,22,gold);rod(c,x+11,22,x+22,-10,gold);
    }
    box(c,-48,21,96,9,red);dot(c,0,-16,48,red,13);dot(c,0,-17,44,cream,10);
    for(const sign of [-1,1]){
      const y=-19-29*(.5+sign*.5*sin(u*9*PI));
      rod(c,sign*62,-58,sign*14,y,'#f8c18d',5);dot(c,sign*14,y,7,mint);
    }
  }
  function hoops(c,u,hue){
    c.translate(134,7);
    dot(c,0,8,38,blue,10);rod(c,0,8,0,-68,cream,7);dot(c,0,-69,8,gold);
    [red,mint,hue].forEach((tint,i)=>{
      const p=clamp((u-i*.22)*2.45);if(!p)return;
      c.save();c.translate(-178*(1-p),-94*(1-p)-i*13-125*4*p*(1-p));
      c.rotate(.46*(1-p));c.strokeStyle=tint;c.lineWidth=7;
      c.beginPath();c.ellipse(0,0,31,9,0,0,tau);c.stroke();c.restore();
    });
  }
  function marbles(c,u,hue){
    const palette=[blue,red,mint,gold,hue];
    for(let i=0;i<5;i++){
      const a=PI+PI*(.5+.49*sin(6*u+i*.54)),r=113+i*9;
      c.save();c.translate(r*cos(a),r*sin(a));c.rotate(i*7+u*14);
      orb(c,0,0,15,palette[i]);path(c,'M-12 -4Q-5 7 0 0T12 4',null,cream,2);c.restore();
    }
  }
  function racer(c,u){
    c.translate(-169+338*u,-118-12*sin(PI*u));c.rotate(-.12*cos(PI*u));
    for(let i=-1;i<=1;i++)rod(c,-46,9*i,-78-8*sin(u*30+i),9*i,i?gold:mint);
    path(c,'M-38 -10L-25 -10 -12 -28H11L24 -10 43 -4V11H-38Z',red,cream);
    path(c,'M-17 -11L-9 -24H8L18 -11Z',ink);rod(c,0,-24,0,-11,cream);
    box(c,34,-4,10,7,gold,2);dot(c,0,1,9,cream);rod(c,0,-3,0,5,ink,3);
    wheels(c,u);
  }
  const effects={robot,teddy,train,yoyo,blocks,top,duck,jack,drum,hoops,marbles,racer};
  const has=kind=>Object.hasOwn(effects,kind);
  function paint(c,kind,r,u,color){
    if(!has(kind)||!(r>0))return;
    c.save();c.scale(r/100,r/100);c.lineCap=c.lineJoin='round';c.shadowBlur=0;
    effects[kind](c,u,color);
    c.restore();
  }
  return {options,has,paint};
})();
