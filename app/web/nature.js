/* Short canvas visitors. The gesture host supplies elapsed time and opacity. */
window.StarNature=(()=>{
  'use strict';
  const options={
    bee:['Bumblebee','curious','M6 9Q0 1 10 3l2 6q2-10 8-5 2 3-3 5M4 10q8-4 16 0v6q-8 7-16 0ZM9 9v9m6-9v9'],
    sprout:['Grow a sprout','hopeful','M12 21v-8Q2 14 3 5q9-1 9 8 0-10 9-10 1 10-9 10M4 21q8-4 16 0'],
    snail:['Snail','amused','M18 12A7 7 0 1 1 4 12a6 6 0 0 1 12 0 4 4 0 0 1-8 0 2 2 0 0 1 4 0M3 18q15 7 18-4V7m-3-1 3 4'],
    bird:['Songbird','joyful','M2 12q6 1 9-6t9 2l2 2-4 1Q17 22 6 17ZM7 13q5 3 7-3M4 3v5H2M4 3l3 1'],
    frog:['Leapfrog','giggly','M4 10Q1 1 10 6h4q9-5 6 4c9 14-25 14-16 0ZM7 9v1m10-1v1m-9 4q4 5 8 0'],
    ladybird:['Ladybird','delighted','M8 6a4 4 0 0 1 8 0M12 6a8 8 0 1 0 .1 16A8 8 0 0 0 12 6V22M8 11v1m8 3v1M2 9l3 2m17-2-3 2'],
    koi:['Koi fish','dreamy','M2 12Q7 2 17 10L22 6v12l-5-4Q7 22 2 12ZM7 11v1M10 8q4 4 0 8'],
    jellyfish:['Jellyfish','awestruck','M3 13a9 9 0 0 1 18 0ZM6 13q4 4 0 8m6-8q-4 4 0 8m6-8q4 4 0 8M8 9v1m8-1v1'],
    mushroom:['Toadstools','surprised','M2 14a10 10 0 0 1 20 0ZM9 14l-2 7h10l-2-7M8 10v1m4-5v1m4 2v1'],
    leaves:['Autumn leaves','inspired','M3 21 16 8M6 18Q-1 6 21 3 20 24 6 18ZM10 14V9m0 5h5'],
    crab:['Crab dance','playful','M5 13a7 5 0 1 0 14 0 7 5 0 1 0-14 0ZM5 13 2 8V3l3 3 2-2q1 6-5 4m17 5 3-5V3l-3 3-2-2q-1 6 5 4M7 17l-4 3m14-3 4 3'],
    owl:['Little owl','intrigued','M4 3l5 3h6l5-3v11a8 8 0 0 1-16 0ZM6 11a3 3 0 1 0 6 0 3 3 0 1 0-6 0Zm6 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0ZM11 16l1 1 1-1']
  };
  const {sin,cos,PI,abs,min}=Math,tau=2*PI;
  const ink='#322242',cream='#fff6e4',gold='#ffcf58',pink='#ff90b7',mint='#76efd0',sky='#77caff',red='#ff626f',purple='#b190ff';
  function oval(c,x,y,a,b,h){
    c.beginPath();c.ellipse(x,y,a,b,0,0,tau);c.fillStyle=h;c.fill();
  }
  function path(c,d,h,stroke,width=3){
    const p=new Path2D(d);
    if(h){c.fillStyle=h;c.fill(p)}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p)}
  }
  function eye(c,x,y,r=4){
    oval(c,x,y,r,r,ink);oval(c,x-r*.3,y-r*.35,r*.33,r*.33,cream);
  }
  function bee(c,t){
    c.translate(123+26*cos(9*t),-74+50*sin(8*t));c.rotate(.2*cos(8*t));
    for(const i of [-1,1]){
      c.save();c.rotate(i*(.5+.34*cos(t*65)));oval(c,0,-23,11,21,'#caf8ffdd');c.restore();
    }
    path(c,'M21 -6 35 0 21 5',ink);
    oval(c,0,0,25,17,gold);
    path(c,'M-3 -16Q5 0-3 16M11 -13Q18 0 11 13',null,ink,7);
    eye(c,-15,-3);oval(c,-13,6,5,3,pink);
  }
  function sprout(c,t){
    c.translate(0,-93);c.rotate(.15*sin(t*10));c.scale(1,.18+.82*min(1,t*2.7));
    path(c,'M0 0Q-5 -26 3 -56',null,mint,6);
    for(const s of [-1,1]){
      c.save();c.translate(0,s*8-35);c.scale(s,1);c.rotate(.2*sin(t*12+s));
      path(c,'M0 0Q-4 -37 43 -34Q44 5 0 0Z',s>0?mint:'#bfea66');
      path(c,'M0 0 31 -24M17 -13L19 -24',null,cream,2);c.restore();
    }
    oval(c,31,-57,5,6,sky);oval(c,30,-59,2,2,cream);
  }
  function snail(c,t){
    c.translate(-81+154*t,123);c.scale(1+.08*cos(t*15),1);
    path(c,'M-43 11Q13 10 21 -8Q40 -18 34 8Q29 28 -43 11',gold);
    for(const i of [-1,1]){
      const x=29+i*8+3*sin(11*t);
      path(c,'M27 -3L'+x+' -21',null,gold,4);oval(c,x,-21,6,6,gold);eye(c,x,-21,3);
    }
    oval(c,-8,-8,23,23,pink);
    path(c,'M-7 -8c-8-10-16 7-4 10 17 5 21-20 4-25-16-4-25 15-17 25',null,cream,4);
  }
  function bird(c,t){
    c.translate(-124+7*cos(14*t),-51-35*abs(sin(t*9)));
    path(c,'M-14 -6-43 -21-37 2-14 9',purple);
    oval(c,0,0,25,21,sky);oval(c,9,5,15,14,cream);
    oval(c,13,-15,17,17,sky);eye(c,18,-19);path(c,'M29 -19 43 -13 28 -9Z',gold);
    c.save();c.rotate(.7*sin(t*26));path(c,'M-1 -1Q-3 -21-36 -15Q-27 17-1 -1',mint);c.restore();
    c.translate(16,-39-20*((t*3)%1));path(c,'M0 0v-15l10 4',null,gold,4);oval(c,-4,0,6,4,gold);
  }
  function frog(c,t){
    c.translate(-96+192*t,-110-53*abs(sin(3*PI*t)));c.rotate(.18*cos(t*9));
    for(const s of [-1,1]){
      oval(c,s*26,13,11,8,mint);oval(c,s*16,-14,12,12,mint);
      oval(c,s*16,-14,9,9,cream);eye(c,s*16,-14,5);
    }
    oval(c,0,2,27,18,mint);oval(c,0,9,17,10,cream);
    path(c,'M-8 5Q0 14 8 5',null,ink);
    for(const s of [-1,1])oval(c,s*18,2,5,3,pink);
  }
  function ladybird(c,t){
    c.rotate(t*4-2);c.translate(0,-125);c.rotate(PI/2+.1*cos(22*t));
    path(c,'M-12 -35-4 -22H4L12 -35',null,cream,3);
    oval(c,0,-18,14,13,ink);
    for(const s of [-1,1]){
      oval(c,s*5,-24,2,3,cream);
      for(let i=-1;i<2;i++)oval(c,s*20,i*12+3*sin(t*30+i+s),6,3,ink);
    }
    oval(c,0,1,21,23,red);path(c,'M0 -19V23',null,ink);
    for(const s of [-1,1])for(const y of [-8,9])oval(c,10*s,y,5,5,ink);
  }
  function koi(c,t){
    c.rotate(3*t-1.5);c.translate(0,-127);c.rotate(.22*sin(t*19));
    c.save();c.translate(-20,0);c.rotate(.46*sin(t*19));path(c,'M0 0Q-7 -15-27 -17L-20 0-27 17Q-7 15 0 0',red);c.restore();
    oval(c,0,0,30,15,cream);oval(c,12,-5,10,9,red);oval(c,-13,3,9,9,gold);
    path(c,'M-5 3Q10 10 0 22L-10 8',pink);eye(c,21,-1);
    oval(c,40,-10-12*sin(t*12),4,4,sky);
  }
  function jellyfish(c,t){
    c.translate(134+10*cos(t*12),38-120*t);c.scale(1+.12*cos(t*15),1);
    for(let j=-2;j<=2;j++){
      c.beginPath();
      for(let i=0;i<21;i++)c.lineTo(10*j+5*sin(t*13+i*.34+j),i*(2.5-.18*abs(j)));
      c.strokeStyle=j%2?mint:purple;c.lineWidth=5;c.stroke();
    }
    path(c,'M-30 0C-30 -45 30 -45 30 0Q20 11 10 0Q0 11-10 0Q-20 11-30 0Z',pink,cream,2);
    path(c,'M-19 -18Q-16 -24-9 -25',null,cream,4);
    for(const s of [-1,1])eye(c,11*s,-10);
  }
  function mushroom(c,t){
    for(const i of [1,-1,0]){
      c.save();c.translate(-132+i*30,55-i*7);
      const h=(i?.58:1)*(.65+.35*min(1,t*4)+.08*sin(14*t+i));
      c.rotate(i*.29);c.scale(h,h);
      path(c,'M-9 -38Q-27 2 0 0Q27 2 9 -38',cream);
      path(c,'M-33 -32C-32 -80 32 -80 33 -32Q0 -21-33 -32Z',i?gold:red);
      for(const x of [-17,0,17])oval(c,x,x?-43:-56,6,6,cream);
      eye(c,-6,-15,3);eye(c,6,-15,3);c.restore();
    }
  }
  function leaves(c,t){
    for(let i=0;i<8;i++){
      c.save();const p=(t*.86+i*.38)%1;
      c.translate((i%2?1:-1)*(129+17*sin(i+12*t)),300*p-160);c.rotate(i+t*8);
      c.scale(.6+.4*abs(cos(i+8*t)),1);
      path(c,'M0 17Q-23 4 0 -25Q23 4 0 17Z',[red,gold,'#f99751'][i%3]);
      path(c,'M0 23V-15M0 5 7 -2M0 -2-6 -8',null,cream,2);c.restore();
    }
  }
  function crab(c,t){
    c.translate(60*sin(t*10),125+5*cos(t*24));
    for(const s of [-1,1]){
      c.save();c.scale(s,1);
      for(let i=0;i<3;i++){
        c.save();c.translate(13+i*7,10);c.rotate(.35*sin(23*t+i));
        path(c,'M0 0 9 4 12 12',null,pink,4);c.restore();
      }
      c.translate(20,0);c.rotate(.35*cos(t*16+s));
      path(c,'M0 0Q17 4 16 -12',null,red,5);
      path(c,'M16 -8Q-1 -12 10 -30L17 -20 25 -31Q34 -9 16 -8',red);
      c.restore();
    }
    oval(c,0,0,26,17,red);for(const s of [-1,1]){oval(c,11*s,-14,8,8,cream);eye(c,11*s,-14)}
    path(c,'M-6 3Q0 10 6 3',null,ink);
  }
  function owl(c,t){
    c.translate(121,-56+6*cos(12*t));
    path(c,'M-37 36 36 30',null,'#efac76',7);oval(c,0,11,23,25,purple);oval(c,0,15,15,16,cream);
    for(const s of [-1,1])oval(c,9*s,33,6,4,gold);
    c.translate(0,-11);c.rotate(.48*sin(t*8));
    path(c,'M-28 -28-9 -18H9L28 -28Q33 23 0 21Q-33 23-28 -28',purple);
    for(const s of [-1,1]){oval(c,12*s,-1,13,14,cream);eye(c,11*s,-1,8)}
    path(c,'M-6 5H6L0 13Z',gold);
  }
  const effects={bee,sprout,snail,bird,frog,ladybird,koi,jellyfish,mushroom,leaves,crab,owl};
  function paint(c,kind,r,u){
    if(!Object.hasOwn(effects,kind)||!(r>0))return;
    c.save();c.scale(r/100,r/100);c.lineJoin=c.lineCap='round';c.shadowBlur=0;
    effects[kind](c,u);c.restore();
  }
  return {options,paint,has:kind=>Object.hasOwn(options,kind)};
})();
