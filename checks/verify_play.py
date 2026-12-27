"""Render each gesture in an isolated browser and verify a clear face."""
from verify_support import start, shutdown, js
start()
try:
    result=js("""
    const cv=document.createElement('canvas');cv.width=cv.height=420;
    const c=cv.getContext('2d',{willReadFrequently:true}),results={};
    for(const [key,[label,mood,path]] of Object.entries(StarPlay.options)){
      if(!StellarArt.poses[mood]||!new Path2D(path))throw Error(key);
      let nearest=999,pixels=0;
      for(let step=1;step<20;step++){
        c.clearRect(0,0,420,420);c.save();c.translate(210,210);
        StarPlay.paint(c,key,100,step/20,'#cf9aff');c.restore();
        const frame=c.getImageData(0,0,420,420).data;
        for(let i=3;i<frame.length;i+=4)if(frame[i]>60){
          pixels++;
          const p=i>>2;
          nearest=Math.min(nearest,Math.hypot(p%420-210,Math.floor(p/420)-210));
        }
      }
      results[key]=[Math.round(nearest),pixels];
    }
    return results;
    """)
    print(result)
    assert len(result)==9 and all(d>=70 and n>2500 for d,n in result.values())
    print("PASS nine gesture icons, expressions, rendering and face clearance at 19 animation points")
finally:
    shutdown()
