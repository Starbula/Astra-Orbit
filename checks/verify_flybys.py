"""Run the real flyby renderer on an accelerated clock in a temporary dashboard."""
import base64
from verify_support import d, delay, js, root, shutdown, start

d('settings',settings={'bubbles':False})
d('register',id='review',name='Review',task='Preview space visitors',status='working')
view=start()
try:
    report=js("""
    const opt={expressions:true,speed:1,intensity:1,reduced:false};
    const dims={w:520,h:420};
    const original=JSON.stringify([state.agents,state.messages,state.events]);
    const stars=['Astra','Verification','Interface','Bridge'].map((name,i)=>{
        const s=StellarArt.create({id:'demo'+i,name,creature:'lyra',mood:'focused',status:'working'},0);
        s.visible=true;s.screen={x:95+i*105,y:307,r:15};return s;
    });
    const before=JSON.stringify(stars);
    const cv=document.createElement('canvas');cv.width=dims.w;cv.height=dims.h;
    const c=cv.getContext('2d',{willReadFrequently:true});
    const surface=document.createElement('canvas');surface.width=1440;surface.height=2110;
    surface.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:100000';
    const out=surface.getContext('2d');
    const bg=out.createLinearGradient(0,0,0,2110);bg.addColorStop(0,'#16102d');bg.addColorStop(1,'#070719');
    out.fillStyle=bg;out.fillRect(0,0,1440,2110);
    out.textAlign='center';out.fillStyle='#efe6ff';out.font='600 33px Segoe UI';
    out.fillText('Astra   /   Visitors to the Universe',720,77);
    const labels={alien:'A curious visitor',world:'Distant world',binary:'Binary stars',rocks:'Asteroid drift',
                  rocket:'Star cruiser',probe:'Solar probe',comet:'Ice comet',rays:'Celestial rays',...Flybys.labels};
    const draw=Flybys.create(StellarArt.random(537),{matches:false});
    const appearances=new Set(),samples=new Map(),arrivals=[];
    let previous='',reacted=0,ignored=0,words='',badges=0;
    const originalText=c.fillText.bind(c);
    c.fillText=(str,...args)=>{if(str.length>1)words=str;else badges++;originalText(str,...args)};
    const byVisitor={},durations={};
    for(let i=0;i<41000&&arrivals.length<25;i++){
      const t=i/5;
      const kind=draw.frame(c,t,stars,dims,opt);
      if(!kind){
        previous='';continue;
      }
      if(!previous)arrivals.push(t);
      previous=kind;
      if(arrivals.length===25)break;
      const frames=samples.get(kind)||[];samples.set(kind,frames);
      const altered=stars.map(s=>draw.appearance(s,t));
      byVisitor[kind]??=Array(4).fill(null);
      durations[kind]??=Array(4).fill(0);
      for(let n=0;n<stars.length;n++){
        if(altered[n].visitWeight>.8)byVisitor[kind][n]=altered[n].current;
        if(altered[n]!==stars[n]){durations[kind][n]++;reacted++;appearances.add(altered[n].current)}
        else ignored++;
      }
      if(frames.length%7===0)frames.push(c.getImageData(0,0,cv.width,246));
      else frames.push(null);
      c.clearRect(0,0,cv.width,cv.height);
    }
    let index=0;
    for(const [kind,frames] of samples){
      const frame=frames[Math.round((frames.length-1)/14)*7];
      frames.length=0;
      c.putImageData(frame,0,0);
      const x=42+(index%4)*345,y=116+Math.floor(index/4)*329;
      out.fillStyle='#16132e';out.strokeStyle='#6a558766';out.lineWidth=1.5;
      out.beginPath();out.roundRect(x,y,320,297,24);out.fill();out.stroke();
      const rng=StellarArt.random(index+1);
      for(let i=0;i<72;i++){out.fillStyle='#dfd9ff60';out.fillRect(x+15+290*rng(),y+15+230*rng(),1.3,1.3)}
      c.clearRect(0,245,cv.width,cv.height-245);
      let top=cv.height,bottom=0;
      for(let j=3;j<245*cv.width*4;j+=4)if(frame.data[j]>30){
        const yy=Math.floor(j/4/cv.width);top=Math.min(top,yy);bottom=Math.max(bottom,yy)
      }
      if(top>bottom)throw Error('No drawing for '+kind);
      out.save();out.beginPath();out.rect(x+2,y+2,316,246);out.clip();
      out.drawImage(cv,x+160-cv.width*.6,y+125-(top+bottom)*.6,cv.width*1.2,cv.height*1.2);out.restore();
      out.font='600 21px Segoe UI';out.fillStyle='#e0d6ff';out.fillText(labels[kind],x+160,y+264);index++;
    }
    window.visitorChart=surface;
    // Freeze time while moving the camera. Measure the actual painted origin
    // and sprite scale, independently of the renderer's projection helpers.
    const cameraCheck=()=>{
      const tracker=Flybys.create(()=>0,{matches:false}), cam={x:.5,y:.5,z:1};
      const layer=document.createElement('canvas');layer.width=dims.w;layer.height=dims.h;
      const ctx=layer.getContext('2d');
      const translate=ctx.translate.bind(ctx),scale=ctx.scale.bind(ctx),label=ctx.fillText.bind(ctx);
      let origin=null,zoom=null,speech=false;
      ctx.translate=(x,y)=>{origin??=[x,y];translate(x,y)};
      ctx.scale=(x,y)=>{zoom??=y;scale(x,y)};
      ctx.fillText=(word,...args)=>{if(word.length>1)speech=true;label(word,...args)};
      function paint(t){
        origin=zoom=null;speech=false;
        const kind=tracker.frame(ctx,t,stars,dims,opt,cam);
        return {kind,origin,zoom,speech};
      }
      for(let i=0;i<120;i++)paint(i);
      for(let i=0;i<39;i++)paint(120+i*.2);
      const a=paint(127.8);
      cam.x+=.20;cam.y-=.10;
      const b=paint(127.8);
      cam.z=2;
      const d=paint(127.8);
      cam.x=1.15;
      const outside=paint(127.8);
      for(let j=1;j<=5;j++)paint(127.8+j*.2);
      cam.x=cam.y=.5;cam.z=1;
      const back=paint(128.8);
      for(let j=1;j<=40;j++)paint(128.8+j*.2);
      const end=paint(137);
      const near=(x,y)=>Math.abs(x-y)<.00001;
      return [a.kind==='alien'&&a.speech,near(b.origin[0]-a.origin[0],-.2*dims.w),
        near(b.origin[1]-a.origin[1],.1*dims.h),near(d.zoom,2*b.zoom),
        near(d.origin[0]-dims.w/2,2*(b.origin[0]-dims.w/2)),
        near(d.origin[1]-dims.h/2,2*(b.origin[1]-dims.h/2)),
        outside.kind===a.kind&&!outside.speech,back.speech&&back.origin[0]!==a.origin[0],
        !end.kind&&!tracker.busy(stars[0])];
    };
    const camera=cameraCheck();
    const blocked=(config,subjects=stars,motion=false)=>{
      const run=Flybys.create(()=>0,{matches:motion});
      for(let i=0;i<160;i++)if(run.frame(c,i,subjects,dims,config))return false;
      return true;
    };
    const inactive=[{...stars[0],a:{status:'completed'}}];
    const protectedStars=[{...stars[0],gesture:{kind:'bounce'}}];
    const quiet=[blocked({...opt,reduced:true}),blocked({...opt,speed:0}),blocked({...opt,intensity:0}),
      blocked({...opt,flybys:false}),blocked(opt,inactive),blocked(opt,protectedStars),blocked(opt,[])];
    const previousVisibility=visible,previousPreview=preview;
    quiet.push(blocked(opt,stars,true));
    const visits=window.StarVisits;
    try{
      window.StarVisits={busy:s=>s===stars[0]};
      const run=Flybys.create(()=>0,{matches:false});
      for(let i=0;i<126;i++)run.frame(c,i,stars,dims,opt);
      quiet.push(!run.busy(stars[0])&&run.busy(stars[1]));
    }finally{window.StarVisits=visits}
    try{
      visible=false;quiet.push(blocked(opt));
      visible=true;preview=true;quiet.push(blocked(opt));
    }finally{visible=previousVisibility;preview=previousPreview}
    return {camera,kinds:[...samples.keys()],arrivals,words,reacted,ignored,badges,byVisitor,durations,moods:[...appearances],quiet,
      untouched:original===JSON.stringify([state.agents,state.messages,state.events])&&before===JSON.stringify(stars)};
    """)
    print(report)
    assert all(report['camera']), report['camera']
    assert len(report['kinds'])==24 and report['words']
    # Frames are sampled at 5 Hz. A flyby must leave time to read each
    # expression and return to the original pose before the visitor leaves.
    for kind, frames in report['durations'].items():
        seconds = [count/5 for count in frames if count]
        assert seconds and min(seconds) >= (6 if kind == 'comet' else 7.4), (kind, seconds)
        assert max(seconds) <= 9.6
    assert report['arrivals'][0]>=120 and all(b-a>=154 for a,b in zip(report['arrivals'],report['arrivals'][1:]))
    assert report['reacted'] and report['ignored'] and {'awestruck','confused'}<=set(report['moods'])
    assert all(report['quiet']) and report['untouched']
    assert report['badges'] and report['byVisitor']['alien']==['awestruck','confused','delighted','curious']
    assert report['byVisitor']['rocks'][2] is None
    delay(600)
    out=root/'captures';out.mkdir(exist_ok=True)
    chart=js("return visitorChart.toDataURL('image/png').split(',')[1]")
    (out/'spaceVisitors.png').write_bytes(base64.b64decode(chart))
    print('PASS 24 encounters, timing, reactions, quiet mode and unchanged worker data')

    # Measure the drawn gaze rather than the home pose. A moving star can
    # pass under a visitor or reveal it again after an interaction.
    gaze=js("""
      const c=document.createElement('canvas').getContext('2d');
      const dims={w:900,h:720},opt={expressions:true,speed:1,intensity:1};
      const s=StellarArt.create({id:'watch',name:'Astra',status:'working',mood:'focused'},0);
      s.visible=true;s.screen={x:240,y:400,r:36};s.gazeX=-1;s.gazeY=.35;
      const run=Flybys.create(()=>0,{matches:false});
      for(let i=0;i<120;i++)run.frame(c,i,[s],dims,opt);
      let peak=0,tilt=0,turn=0,previous=s;
      for(let i=0;i<=17*60;i++){
        const t=120+i/60;
        if(i===410)s.screen.x=740;
        run.frame(c,t,[s],dims,opt);
        const a=run.appearance(s,t),again=run.appearance(s,t);
        if(a.gazeX!==again.gazeX||a.roll!==again.roll)throw Error('Repeated paint changed gaze');
        peak=Math.max(peak,Math.hypot(a.gazeX-previous.gazeX,a.gazeY-previous.gazeY));
        tilt=Math.max(tilt,Math.abs(a.roll-previous.roll));
        turn=Math.max(turn,Math.abs(a.gazeX-s.gazeX));
        previous=a;
      }
      return {peak,tilt,turn,restored:previous===s};
    """)
    print('Gaze at 60 fps',gaze)
    assert gaze['turn']>1 and gaze['restored']
    assert gaze['peak']<.1 and gaze['tilt']<.02, gaze

    # Exercise Qt pointer capture and the actual Universe render loop. Freeze
    # only the visitor clock so the drag distance can be compared in pixels.
    from PySide6.QtCore import QPoint, Qt
    from PySide6.QtTest import QTest
    from verify_support import wait_for
    start_at=js("""
      const renderer=Flybys.create(()=>0,{matches:false});
      const layer=document.createElement('canvas').getContext('2d');
      let ready=false;
      window.visitorSample=null;
      window.Flybys={...renderer,frame(ctx,t,active,dims,opt,cam){
        if(!ready){
          for(let i=0;i<120;i++)renderer.frame(layer,i,active,dims,opt,cam);
          for(let i=0;i<39;i++)renderer.frame(layer,120+i*.2,active,dims,opt,cam);
          ready=true;
        }
        const translate=ctx.translate;
        ctx.translate=function(x,y){
          window.visitorSample={x,y,z:cam.z};
          ctx.translate=translate;
          translate.call(ctx,x,y);
        };
        try{return renderer.frame(ctx,127.8,active,dims,opt,cam)}
        finally{ctx.translate=translate}
      }};
      const r=document.querySelector('#universe').getBoundingClientRect();
      return [r.left+.22*r.width,r.top+.42*r.height];
    """)
    wait_for("window.visitorSample")
    before=js("return visitorSample")
    here=QPoint(*map(round,start_at))
    there=here+QPoint(89,-54)
    widget=view.focusProxy() or view
    QTest.mousePress(widget,Qt.LeftButton,Qt.NoModifier,here)
    delay(80)
    QTest.mouseMove(widget,there,60)
    delay(180)
    QTest.mouseRelease(widget,Qt.LeftButton,Qt.NoModifier,there)
    delay(160)
    after=js("return visitorSample")
    print("Camera drag",before,after)
    assert abs(after['x']-before['x']-89)<2 and abs(after['y']-before['y']+54)<2
    js("document.querySelector('[data-camera=in]').click()")
    wait_for("visitorSample.z>1.15")
    print('PASS pointer drag, zoom button, offscreen flight and return')
finally:
    shutdown()
