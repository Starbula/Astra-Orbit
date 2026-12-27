/* Sky visitors drawn in local, rightward-facing coordinates. */
window.SpaceFauna=({shape,ellipse,glow,gradient})=>{
  const {sin,cos}=Math;
  const ivory='#fff8e6',mint='#99ffe0',rose='#ff98cc',gold='#ffcf7a',sky='#9adaff',navy='#201943';
  const labels={whale:'Star whale',medusa:'Prism jelly',dragon:'Comet dragon',hatchlings:'Alien hatchlings',
    turtle:'Atlas turtle',moth:'Moon moth',phoenix:'Solar phoenix',axolotl:'Nebula axolotl'};
  const responses={
    whale:['awestruck','intrigued','dreamy','delighted'],
    medusa:['curious','puzzled','inspired','awestruck'],
    dragon:['excited','startled','astonished','curious'],
    hatchlings:['amused','confused','delighted','surprised'],
    turtle:['dreamy','curious','amused','intrigued'],
    moth:['inspired','awestruck','delighted','puzzled'],
    phoenix:['astonished','excited','awestruck','inspired'],
    axolotl:['delighted','curious','amused','confused']
  };
  const wash=(c,a,b,d)=>gradient(c.createLinearGradient(0,-23,0,24),a,b,d);
  function eye(c,x,y,r=3){
    ellipse(c,x,y,r,r,navy,ivory,.8);ellipse(c,x+r*.25,y-r*.35,r*.38,r*.38,ivory);
  }
  function whale(c,t,v){
    c.rotate(.09*sin(1.3*t));glow(c,0,0,74,'#5483d5');
    c.save();c.translate(-48,1);c.rotate(.44*sin(2*t));
    shape(c,'M8 -6Q-21 -2-42 -20Q-42 -6-32 0Q-52 4-50 19Q-28 5 8 6',v.hue,sky);
    c.restore();
    shape(c,'M-55 -4C-17 -18 43 -50 62 -6C79 33 6 39-55 5Z',wash(c,sky,'#6673d4','#392469'),sky);
    shape(c,'M-34 10Q16 24 63 3Q53 44-34 10',ivory);
    shape(c,'M14 19l11 5m2-7 11 5m1-8 10 4',null,'#968fc2',1.4);
    for(let i=0;i<10;i++)ellipse(c,i*7-26,1-i+3*sin(i*1.5),1+i%3*.5,1.3,mint);
    c.save();c.translate(5,9);c.rotate(.23*sin(t*2));
    shape(c,'M0 0Q-28 4-36 26Q-8 25 7 1','#716ed1',sky);c.restore();
    eye(c,44,-4,4);
    for(let i=0;i<5;i++){
      const f=(t*.65+i/5)%1;
      ellipse(c,16+f*(i-2)*10,-24-26*f,3-f,3-f,null,sky);
    }
  }
  function medusa(c,t,v){
    c.rotate(-.25);glow(c,22,0,55,v.hue);
    for(let i=-4;i<=4;i++){
      c.beginPath();
      for(let k=0;k<27;k++){
        const f=k/26,x=14-f*(83+17*cos(i*3)),y=i*5+(5+10*f)*sin(3*t-8*f+i*.6);
        c.lineTo(x,y);
      }
      const tint=[mint,rose,sky][(i+6)%3];
      c.strokeStyle=gradient(c.createLinearGradient(-85,0,14,0),tint+'00',tint,v.hue);
      c.lineWidth=i%2?2:4;c.stroke();
    }
    c.translate(14,0);c.scale(1,1+.15*sin(3*t));
    shape(c,'M0 -34C60 -35 60 35 0 34Q-12 17 0 10Q-15 0 0 -10Q-12 -21 0 -34',
      wash(c,'#fff9ffcc',v.hue+'c4','#4740c1a8'),ivory);
    for(const s of [-1,1]){
      c.save();c.scale(1,s);shape(c,'M0 10Q35 14 44 0',null,'#ffffff99',1.2);
      for(let j=0;j<5;j++)ellipse(c,3+j*6,27-j*2,1.4,1.4,ivory);
      c.restore();
    }
  }
  function dragon(c,t,v){
    const y=i=>15*sin(t*2.3-i*.42);
    for(let i=23;i>=0;i--){
      const r=12-i*.43,x=44-6*i,h=y(i);
      shape(c,'M'+x+' '+(h-r*.6)+'l-9 -11 12 7',gold);
      ellipse(c,x,h,r,r,v.hue);
      ellipse(c,x,h+r*.48,r*.7,r*.32,ivory);
      ellipse(c,x,h-r*.42,1.5,1.5,mint);
    }
    c.translate(47,y(0));c.rotate(.21*cos(t*2.3));
    shape(c,'M-8 0-31 -10-18 -12-31 -27-9 -19-4 -26 6 -10',rose,gold);
    shape(c,'M-4 -8-18 -31-8 -24-10 -35 4 -12',gold);
    shape(c,'M-16 -5Q-4 -25 13 -11L26 -5Q34 11 17 11L-3 13Q-19 12-16 -5',v.hue,ivory);
    eye(c,7,-5,4);ellipse(c,23,-1,2,1,navy);
    shape(c,'M21 5Q31 1 42 12T22 22Q-2 14-18 25',null,gold,1.7);
  }
  function hatchlings(c,t,v){
    for(let i=0;i<3;i++){
      c.save();c.translate(48-i*49,15*sin(t*2+i*2));c.rotate(.2*cos(t*2+i));
      const hue=[mint,rose,v.hue][i];glow(c,0,0,33,hue);
      ellipse(c,0,-6,20,21,'#b8fff925',sky);
      shape(c,'M0 -14Q-1 -24-10 -21',null,hue,2);
      ellipse(c,-10,-21,3,3,gold);ellipse(c,0,-3,15,13,hue);
      for(const s of [-1,1])eye(c,s*6+1,-5,3.5);
      shape(c,'M-3 1Q0 5 3 1',null,navy,1.5);
      shape(c,'M-18 2-10 8-4 3 2 9 10 5 18 9Q10 33-11 19Z',ivory,sky);
      ellipse(c,2,14,4,2,hue);c.restore();
    }
  }
  function turtle(c,t,v){
    c.rotate(.09*cos(t));glow(c,0,0,51,mint);
    for(const s of [-1,1]){
      c.save();c.scale(1,s);
      for(const x of [-23,17]){
        c.save();c.translate(x,12);c.rotate(.47*sin(2*t+x));
        shape(c,'M-6 0Q-12 15-31 25Q-6 32 10 1',mint,sky);c.restore();
      }
      c.restore();
    }
    ellipse(c,38,0,17,12,mint);eye(c,45,-3);
    ellipse(c,-3,0,36,24,wash(c,mint,'#217d91',navy),mint,2);
    shape(c,'M-18 0-10 -12H6L14 0 6 12H-10ZM-10 -12-15 -22M6 -12 12 -21M14 0H32M-18 0H-38M6 12 12 21M-10 12-15 22',null,gold,1.5);
    glow(c,-2,0,10,v.hue);ellipse(c,-2,0,4,4,ivory);
  }
  function moth(c,t,v){
    glow(c,0,0,64,v.hue);
    for(const s of [-1,1]){
      c.save();c.scale(1,s*(.68+.31*sin(4*t)));
      shape(c,'M0 0Q-23 49-59 39Q-35 26-43 17Q-24 -3 0 0',v.hue,mint);
      shape(c,'M11 0Q37 26 34 59Q-8 53-23 18L0 0',wash(c,sky,v.hue,'#594aa4'),mint);
      shape(c,'M10 3 29 54M4 5 4 43M1 6-13 30',null,'#fff7',1.5);
      ellipse(c,12,31,10,12,navy,gold,2);
      shape(c,'M14 23Q1 31 14 39Q10 30 14 23',ivory);
      shape(c,'M15 0Q27 15 39 10',null,gold,2);c.restore();
    }
    ellipse(c,-2,0,22,5,ivory);ellipse(c,17,0,7,7,gold);
  }
  function phoenix(c,t,v){
    glow(c,10,0,54,'#ff8857');
    for(let i=-2;i<=2;i++){
      const y=i*9+9*sin(t*3+i);
      shape(c,'M0 0Q-33 '+(y-21)+' -97 '+y+'Q-44 '+(y+10)+' 0 5',i%2?rose:gold);
    }
    ellipse(c,0,0,29,10,'#ff7854');ellipse(c,27,-6,12,11,gold);eye(c,30,-9);
    shape(c,'M37 -8 53 -4 37 -1Z',ivory);
    c.rotate(.92*sin(t*3.1));
    for(let i=0;i<6;i++){
      c.rotate(-.19);
      shape(c,'M8 3Q-16 -15-26 -51Q-34 -23-10 6',i%2?gold:'#ff8059',ivory);
    }
  }
  function axolotl(c,t,v){
    const y=24*sin(t*2.5);
    shape(c,'M0 -9Q-45 -26-76 '+y+'Q-45 25 0 9',rose,ivory);
    shape(c,'M0 0Q-32 0-72 '+y,null,ivory,3);
    ellipse(c,0,0,31,13,'#ffb3ca');
    for(const s of [-1,1]){
      c.save();c.scale(1,s);c.translate(23,0);
      for(let i=0;i<3;i++){
        c.rotate(.46+.08*cos(t*3));
        shape(c,'M7 12Q15 28 2 39Q-6 29 1 10',rose);
        shape(c,'M3 12 4 32',null,ivory,2);
      }
      c.restore();
    }
    ellipse(c,27,1,23,18,wash(c,ivory,'#ffcbe4',rose),ivory);
    for(const s of [-1,1]){eye(c,31+s*10,-2,3.5);ellipse(c,31+s*12,4,4,2,rose)}
    shape(c,'M27 5Q31 10 35 5',null,navy,1.5);
  }
  return {draw:{whale,medusa,dragon,hatchlings,turtle,moth,phoenix,axolotl},responses,labels};
};

