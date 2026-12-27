/* Local canvas paintings, positioned and timed by the Universe. */
window.Phenomena=helpers=>{
  'use strict';
  const {shape,ellipse,glow,gradient}=helpers;
  const {sin,cos,PI}=Math,tau=2*PI;
  const white='#fff5de',gold='#ffcc78',steel='#b2c2ed',ink='#171334',ice='#9df6ff';
  const metal=c=>gradient(c.createLinearGradient(0,-16,0,16),white,steel,'#635782',ink);
  function eclipse(c,t){
    const x=34*sin(.42*t),y=4*sin(.84*t);
    glow(c,0,0,79,'#ff8844');
    for(let j=0;j<18;j++){
      const a=j*tau/18+t*.075,d=32+8*sin(t+j);
      glow(c,d*cos(a),d*sin(a),14,'#ff9037');
    }
    ellipse(c,0,0,30,30,gradient(c.createRadialGradient(-7,-4,1,0,0,31),white,'#ffce5a','#ff8539'),white,2);
    ellipse(c,x,y,29,29,gradient(c.createLinearGradient(x-25,0,x+25,0),'#291d4e','#100d22','#07071a'),'#ffeba388');
    glow(c,0,-29,12,white);
  }
  function sail(c,t,v){
    c.rotate(-.41+.17*sin(.5*t));c.scale(1,.82+.09*cos(t));
    for(let j=0;j<4;j++){
      c.rotate(PI/2);
      const tint=j%2?gold:v.hue;
      shape(c,'M3 -3L53 -6Q24 -19 6 -53Z',
        gradient(c.createLinearGradient(0,-48,39,0),tint+'77',white,tint+'88'),tint,1.7);
      shape(c,'M0 0V-59M5 -45Q11 -14 47 -6',null,white+'af');
      ellipse(c,0,-59,2,2,white);
    }
    ellipse(c,0,0,7,7,ink,white,2);glow(c,0,0,12,ice);
  }
  function pulsar(c,t,v){
    c.rotate(.42+sin(t*1.35)*.55);
    for(let i=0;i<2;i++){
      c.rotate(PI);
      shape(c,'M-2 0L-16 -76H16L2 0Z',gradient(c.createLinearGradient(0,0,0,-76),white,ice+'7f',v.hue+'00'));
      const d=(t*35)%64;
      ellipse(c,0,-d,3+d*.12,1+d*.02,null,'#c5ffff9a',1.6);
    }
    for(let j=0;j<4;j++){
      const r=17+5*j;
      ellipse(c,0,0,r,5+2*j,null,v.hue+'a8',1.6);
    }
    glow(c,0,0,44,v.hue);ellipse(c,0,0,10,10,white,ice,2);
  }
  function station(c,t,v){
    c.rotate(t*.24);glow(c,0,0,57,v.hue);
    for(const r of [35,42])ellipse(c,0,0,r,r,null,steel,2);
    for(let j=0;j<8;j++){
      c.rotate(PI/4);
      if(j%2===0)shape(c,'M0 -31V0',null,steel,4);
      shape(c,'M-10 -44L-7 -33H7L10 -44Z',j%2?gold:metal(c),white);
      c.fillStyle=j%2?ink:ice;c.fillRect(-5,-40,10,3);
    }
    ellipse(c,0,0,15,15,metal(c),white);ellipse(c,0,0,9,9,ink,ice,2);
    ellipse(c,0,0,3,3,v.hue);
  }
  function vortex(c,t,v){
    c.rotate(-.37);c.scale(1,.69);glow(c,0,0,78,v.hue);
    for(let i=0;i<3;i++){
      for(let j=0;j<44;j++){
        const r=6+j*1.48,a=i*tau/3+t*.32+j*.098;
        const x=r*cos(a),y=r*sin(a);
        ellipse(c,x,y,4.7-j*.07,3.8-j*.06,v.hue+'54');
        ellipse(c,x+3*cos(j*2),y+3*sin(j*5),j%6===0?1.8:.9,1.1,j%2?ice:white);
      }
    }
    glow(c,0,0,30,gold);ellipse(c,0,0,8,8,white);
  }
  function lander(c,t,v){
    c.translate(0,7*sin(t*1.3));c.rotate(.09*cos(t*1.3));
    const length=34+8*sin(10*t);
    shape(c,'M-6 12L0 '+length+'L6 12Z',gradient(c.createLinearGradient(0,12,0,length),white,gold,'#fa905000'));
    for(const k of [-1,1]){
      c.save();c.scale(k,1);
      shape(c,'M10 0L33 29H23M15 11L31 13L33 29',null,steel,2.8);
      shape(c,'M26 29H40',null,gold,4);c.restore();
    }
    shape(c,'M-20 4L-16 -17L-8 -25H8L16 -17L20 4Z',metal(c),white);
    shape(c,'M-13 -16H13L8 -7H-8Z',ink,ice);
    shape(c,'M-23 1H23V13H-23Z',gold,white);
    shape(c,'M-11 -21V-41',null,steel,2);glow(c,-11,-41,8,v.hue);
    ellipse(c,-11,-41,3,3,white);
  }
  function prism(c,t,v){
    c.rotate(.17*sin(t*.64));
    const hues=['#ff818c','#ffbe65','#ffe99f','#97ffc0',ice,'#99a3ff','#df8dff'];
    hues.forEach((tint,i)=>{
      c.beginPath();c.moveTo(14,2);c.lineTo(101,(i-3)*(10+4*sin(t*.9)));
      c.lineWidth=3.5;c.strokeStyle=gradient(c.createLinearGradient(14,0,100,0),tint,tint+'da',tint+'00');c.stroke();
    });
    shape(c,'M-98 6L-15 2',null,gradient(c.createLinearGradient(-98,0,-15,0),'#ffffff00',white),4);
    shape(c,'M0 -41L32 24L0 37L-32 24Z',
      gradient(c.createLinearGradient(-26,0,23,0),v.hue+'9f','#cafaffaa','#6f66c7bb'),ice,1.5);
    shape(c,'M0 -41V37M-15 2H15M-30 24L0 12L30 24',null,white,1.3);
    glow(c,15,2,11,white);
  }
  function observatory(c,t,v){
    c.rotate(-.42+.22*cos(t*.69));
    shape(c,'M-38 -19H20L43 -26V26L20 19H-38Z',metal(c),white);
    for(const x of [-28,-12,14]){c.fillStyle=gold;c.fillRect(x,-19,4,38)}
    ellipse(c,-38,0,8,19,'#bba3c4',white,2);
    ellipse(c,43,0,11,26,ink,gold,3);
    ellipse(c,43,0,7,21,gradient(c.createLinearGradient(0,-21,0,21),ice,v.hue,ink));
    ellipse(c,43,-8,3,6,white);
    shape(c,'M-19 -20V-34M-30 -36Q-19 -19 -8 -36Z',steel,white,2);
    for(const k of [-1,1]){
      c.save();c.scale(1,k);c.beginPath();c.arc(45,0,22+6*sin(t*2),-.31,.31);
      c.strokeStyle=ice+'81';c.lineWidth=2;c.stroke();c.restore();
    }
  }
  const draw={eclipse,sail,pulsar,station,vortex,lander,prism,observatory};
  const labels={eclipse:'Solar eclipse',sail:'Solar sail',pulsar:'Pulsar',station:'Orbital station',
    vortex:'Spiral galaxy',lander:'Lunar lander',prism:'Starlight prism',observatory:'Space telescope'};
  const responses={
    eclipse:['awestruck','intrigued','astonished','curious'],
    sail:['hopeful','curious','inspired','delighted'],
    pulsar:['surprised','analytical','awestruck','confused'],
    station:['proud','intrigued','curious','excited'],
    vortex:['dreamy','absorbed','inspired','puzzled'],
    lander:['curious','skeptical','amused','astonished'],
    prism:['delighted','intrigued','awestruck','playful'],
    observatory:['puzzled','curious','surprised','intrigued']
  };
  return {draw,responses,labels};
};
