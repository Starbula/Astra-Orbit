/* One-shot decorations. Time and opacity belong to the gesture renderer.
   Draw in a local space where the star has radius 100. */
window.StarMagic=(()=>{
  'use strict';
  const {PI,sin,cos,min,max}=Math, turn=PI*2;
  const ease=x=>{x=min(1,max(0,x));return x*x*(3-2*x)};
  function dot(c,x,y,r,fill){
    c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,turn);c.fill();
  }
  function sparkle(c,x,y,r,tint){
    c.save();c.translate(x,y);c.scale(r,r);
    c.fillStyle=tint;c.beginPath();c.moveTo(0,-1.2);
    for(let i=0;i<4;i++){
      c.quadraticCurveTo(.1,-.1,1.2,0);c.rotate(PI/2);
    }
    c.fill();dot(c,0,0,.21,'white');c.restore();
  }
  function glow(c,x,y,r,tint,power){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,tint);g.addColorStop(1,'transparent');
    c.save();c.globalAlpha*=power;dot(c,x,y,r,g);c.restore();
  }

  function crown(c,u,color){
    const drop=ease(u/.25);
    c.translate(-5,-101-44*(1-drop)+4*sin(turn*u*2));
    c.rotate(-.12+.23*(1-drop)+.045*sin(turn*u));
    glow(c,0,-27,90,'#ffcd52',.35);
    const gold=c.createLinearGradient(0,-62,0,4);
    gold.addColorStop(0,'#ffffcd');gold.addColorStop(.5,'#ffda6b');
    gold.addColorStop(.85,'#f7973e');gold.addColorStop(1,'#ffef97');
    c.fillStyle=gold;c.strokeStyle='#fff6bb';c.lineWidth=3;
    c.beginPath();c.moveTo(-46,4);c.lineTo(-58,-46);
    c.quadraticCurveTo(-23,0,0,-63);c.quadraticCurveTo(23,0,58,-46);
    c.lineTo(46,4);c.quadraticCurveTo(0,-6,-46,4);c.fill();c.stroke();
    c.beginPath();c.moveTo(-47,-7);c.quadraticCurveTo(0,-17,47,-7);c.stroke();
    for(const side of [-1,1]){
      dot(c,side*58,-46,6,'#fff8c4');dot(c,side*31,-17,4,'#fffbea');
    }
    c.beginPath();c.moveTo(0,-39);c.lineTo(10,-24);c.lineTo(0,-10);c.lineTo(-10,-24);c.closePath();
    c.fillStyle=color;c.fill();c.stroke();
    sparkle(c,-2,-27,4,'white');sparkle(c,0,-64,11+3*sin(turn*u*3),'#fffadb');
    for(const s of [-1,1])sparkle(c,s*75,-29+14*s,7+4*sin(turn*u*2+s),'#fff2a6');
  }

  function flower(c,u){
    const shades=['#d9acff','#ff96c6','#fff0eb','#ffb4e5','#c0d8ff'];
    c.rotate(.07*sin(turn*u));
    c.strokeStyle='#82e8c0';c.lineWidth=4;c.beginPath();c.arc(0,0,107,-2.63,-.51);c.stroke();
    for(let i=-2;i<=2;i++){
      const bloom=ease((u-.05*(i+2))/.23);
      if(!bloom)continue;
      c.save();c.rotate(i*.48);c.translate(0,-107);
      const size=bloom*(i===0?1.22:1);
      c.scale(size,size);c.rotate(.23*sin(turn*u+i)-.45*(1-bloom));
      for(const s of [-1,1]){
        c.fillStyle=s<0?'#60ca9d':'#aeffd5';
        c.beginPath();c.ellipse(s*23,-13,17,7,.8*s,0,turn);c.fill();
      }
      c.fillStyle=shades[i+2];c.strokeStyle='#fff5fc';c.lineWidth=1.7;
      for(let j=0;j<5;j++){
        c.beginPath();c.ellipse(0,-14,10,14,0,0,turn);c.fill();c.stroke();c.rotate(turn/5);
      }
      dot(c,0,0,10,'#ffd465');dot(c,-2,-3,4,'#fffaaf');
      c.restore();
    }
    for(let i=0;i<6;i++){
      const v=(u+i/6)%1;
      c.save();c.globalAlpha*=sin(v*PI);
      c.translate((i%2?1:-1)*(123+14*sin(v*turn+i)),v*178-103);
      c.rotate(7*v+i);c.fillStyle=shades[i%5];
      c.beginPath();c.ellipse(0,0,6,10,0,0,turn);c.fill();c.restore();
    }
  }

  function aurora(c,u,color){
    // The ribbons follow two rippling arcs above and around the star.
    const t=turn*u;
    c.globalCompositeOperation='lighter';
    for(let layer=0;layer<2;layer++){
      const g=c.createLinearGradient(-170,0,170,0);
      g.addColorStop(0,color);g.addColorStop(.33,'#79ffe2');
      g.addColorStop(.66,'#6fcaff');g.addColorStop(1,'#f08dfb');
      const ridge=new Path2D(),curtain=new Path2D();
      for(let i=0;i<=60;i++){
        const a=PI*(i/60-.5),s=sin(a),h=cos(a);
        const d=119+26*layer+10*sin(a*5+t*2+layer)+5*sin(a*9-t);
        const x=s*d,y=-h*d+13;
        if(i===0)ridge.moveTo(x,y);else ridge.lineTo(x,y);
        const length=(.35+.65*h)*(28+17*sin(3*a-t*2)+13*cos(8*a+t));
        curtain.moveTo(x,y);curtain.lineTo(x+s*length*.4,y-length);
      }
      c.save();c.strokeStyle=g;c.globalAlpha*=layer?.65:.9;
      c.lineWidth=3.4;c.stroke(ridge);c.globalAlpha*=.29;
      c.lineWidth=4;c.stroke(curtain);c.globalAlpha*=.52;c.lineWidth=19;c.stroke(ridge);c.restore();
    }
    for(let i=0;i<9;i++){
      const a=(i-4)*.34+.06*sin(t+i);
      sparkle(c,sin(a)*173,-cos(a)*173+9,5+3*sin(2*t+i*3),'#c1fff8');
    }
  }

  function meteor(c,u,color){
    c.rotate(-.52);
    for(let i=0;i<5;i++){
      const p=(u*1.35+.2*i)%1;
      const x=192-p*450,y=-103-(i*3%5)*17;
      c.save();c.globalAlpha*=ease(p*5)*ease((1-p)*5);
      const size=i%2?7:12,tail=c.createLinearGradient(x,0,x+115,0);
      tail.addColorStop(0,'#fffcd0');tail.addColorStop(.32,i%2?color:'#ffbd79');tail.addColorStop(1,'transparent');
      c.beginPath();c.moveTo(x,y-size*.56);c.lineTo(x+115,y);c.lineTo(x,y+size*.56);
      c.fillStyle=tail;c.fill();glow(c,x,y,size*2.6,'#ffe294',.72);
      sparkle(c,x,y,size,'#fff9cf');
      for(let j=1;j<=4;j++)dot(c,x+j*18,y+10*sin(i+j*2+p*8),3-.45*j,'#fff1b0');
      c.restore();
    }
  }

  function bubbles(c,u,color){
    for(let i=0;i<10;i++){
      const p=(u*1.13+i*.1)%1,side=i%2?1:-1;
      const r=12+(i*7%5)*3;
      c.save();c.globalAlpha*=ease(p*6)*ease((1-p)*8);
      c.translate(side*(119+r*.8+14*sin(i+p*turn)),87-p*254);
      if(p>.84){
        for(let j=0;j<6;j++){
          c.rotate(turn/6);sparkle(c,0,-r*(1+6*(p-.84)),4,'#b6fbff');
        }
      }else{
        c.scale(r,r);
        const film=c.createRadialGradient(-.16,-.19,.31,0,0,1);
        film.addColorStop(0,'#b8e9ff08');film.addColorStop(.76,'#c299ff40');film.addColorStop(1,'#7fe4ff99');
        dot(c,0,0,1,film);
        c.strokeStyle=i%2?'#a2f1ff':color;c.lineWidth=.1;c.stroke();
        c.lineWidth=.15;c.strokeStyle='white';c.beginPath();c.arc(0,0,.74,3.6,4.47);c.stroke();
        c.strokeStyle='#ffbcf1';c.beginPath();c.arc(0,0,.83,.46,1.5);c.stroke();
        dot(c,-.73,-.04,.08,'white');
      }
      c.restore();
    }
  }

  function moon(c,u){
    c.translate(83+11*sin(turn*u),-111-14*sin(PI*u));
    glow(c,0,0,78,'#ffe99a',.44);
    c.save();c.rotate(-.26+.16*cos(turn*u));
    const pearl=c.createLinearGradient(-35,-32,24,42);
    pearl.addColorStop(0,'#ffffef');pearl.addColorStop(1,'#ffcf73');
    c.fillStyle=pearl;c.strokeStyle='#fff8cc';c.lineWidth=2.5;
    c.beginPath();c.moveTo(9,-44);c.bezierCurveTo(-55,-55,-70,39,-7,45);
    c.quadraticCurveTo(27,48,41,15);c.bezierCurveTo(-1,35,-26,-19,9,-44);
    c.fill();c.stroke();c.restore();
    sparkle(c,17,-16,14+3*sin(u*turn*2),'#fff4a5');
    sparkle(c,46,-35,8,'#ffe8a7');sparkle(c,-64,-21,6,'white');
    c.translate(20+14*cos(u*turn),35);
    c.fillStyle='#e5dcff';c.beginPath();c.moveTo(-25,12);
    c.bezierCurveTo(-49,12,-43,-14,-24,-9);c.bezierCurveTo(-17,-37,16,-35,20,-11);
    c.bezierCurveTo(45,-21,51,12,30,12);c.closePath();c.fill();
  }

  const effects={crown,flower,aurora,meteor,bubbles,moon};
  function paint(c,kind,r,u,color){
    if(!Object.hasOwn(effects,kind)||!(r>0))return;
    c.save();c.scale(r/100,r/100);c.lineJoin='round';c.lineCap='round';
    c.shadowBlur=0;
    effects[kind](c,u,color);
    c.restore();
  }
  return {paint};
})();
