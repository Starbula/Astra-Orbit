"""Render the actual star at three controlled work rates in an isolated dashboard."""
from verify_support import d, delay, js, shutdown, start, root
out=root/'captures';out.mkdir(exist_ok=True)
view = start()
try:
    view.resize(1280,540)
    delay(300)
    values=js("""const a={id:'sample',name:'Astra',status:'working',started:700,creature:'astra',mood:'focused',energy:'natural'};
    const make=(time,text,type='progress')=>({time,text,type,agent:a.id});
    const reject=[make(999,'x','heartbeat'),make(998,'y','ack'),make(996,'test','typing'),make(998,'a','work_bubble'),make(990,'started','registered'),make(200,'old'),make(996,'sample','message')];
    const level=(reports,time=1000,status='working')=>StellarArt.activityLevel({...a,status,workTimes:workReports(a,{events:reports},1000)},time);
    const jobs=[make(999,'one'),make(997,'two'),make(995,'three'),make(992,'four')];
    const stages=[reject,jobs.slice(0,2),jobs];
    const surface=document.createElement('div');
    surface.style.cssText='position:fixed;inset:0;background:radial-gradient(ellipse at 60% 45%,#19102d,#080616 90%);display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:999999;color:#faf6ff';
    const heading=document.createElement('h1');heading.textContent='Astra   /   Activity flares';heading.style.cssText='font-size:32px;letter-spacing:-.3px;margin-top:14px';
    const grid=document.createElement('div');grid.style.cssText='display:flex;align-items:center;justify-content:center;gap:6px';
    surface.append(heading,grid);document.body.append(surface);
    const glow=[];
    for(let i=0;i<3;i++){
      const cfg={zoomUI:1,quality:'high',particles:1,intensity:1,reduced:false,speed:1,expressions:true};
      const b={...a,workTimes:workReports(a,{events:stages[i]},1000).map(t=>t+Date.now()/1000-1000)};
      const s=StellarArt.create(b,0);StellarArt.tick(s,.016,0,cfg,0,0);
      const cell=document.createElement('div');cell.style.cssText='color:#e8ddff;text-align:center;font-size:19px;font-weight:600';
      const can=document.createElement('canvas');can.width=800;can.height=704;can.style.cssText='width:400px;height:352px;display:block;margin-bottom:-5px';
      const c=can.getContext('2d');StellarArt.render(c,s,400,346,142,cfg);
      const data=c.getImageData(0,0,800,704).data;
      let sum=0;for(let j=0;j<data.length;j+=4)sum+=data[j+3];
      glow.push(sum);cell.append(can,['Quiet','Two recent updates','Four recent updates'][i]);grid.append(cell);
    }
    return [level(reject),level(jobs.slice(0,1)),level(jobs.slice(0,2)),level(jobs),level(jobs,1070),level(jobs,1000,'idle'),level([jobs[0],jobs[0]]),glow]
    """)
    print('Sample intensities and rendered light',values)
    assert values[0]==values[4]==values[5]==0 and 0<values[1]<values[2]<values[3] and values[6]==values[1]
    assert values[7][0]<values[7][1]<values[7][2]
    delay(300)
    view.grab().save(str(out/'flareComparison.png'))
finally:
    shutdown()

