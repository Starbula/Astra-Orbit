"""Check all Nature gestures against the actual Qt canvas."""
from verify_support import start, js, shutdown

start()
try:
    results = js("""
    const cv=document.createElement('canvas');cv.width=cv.height=420;
    const c=cv.getContext('2d',{willReadFrequently:true}),results={};
    if(StarNature.has('__proto__'))throw Error('unsafe lookup');
    StarNature.paint(c,'constructor',100,.5);
    for(const [key,[label,mood,path]] of Object.entries(StarNature.options)){
      if(!label||!StellarArt.poses[mood]||!StarNature.has(key)
          ||StarToys.has(key)||StarPlay.has(key))throw Error(key);
      c.clearRect(0,0,420,420);c.stroke(new Path2D(path));
      if(!c.getImageData(0,0,24,24).data.some(v=>v))throw Error(key+' icon');
      let nearest=999,smallest=Infinity;
      const frames=new Set();
      for(let step=0;step<=24;step++){
        c.clearRect(0,0,420,420);c.save();c.translate(210,210);
        StarNature.paint(c,key,100,step/24,'#cf9aff');
        if(c.getTransform().e!==210||c.lineWidth!==1)throw Error(key+' leaked style');
        c.restore();
        const frame=c.getImageData(0,0,420,420).data;
        let count=0,sum=0;
        for(let i=3;i<frame.length;i+=4)if(frame[i]>30){
          count++;sum+=i;
          const p=i>>2;
          nearest=Math.min(nearest,Math.hypot(p%420-210,Math.floor(p/420)-210));
        }
        smallest=Math.min(smallest,count);frames.add(sum);
      }
      results[key]=[Math.floor(nearest),smallest,frames.size];
    }
    return results;
    """)
    print(results)
    assert len(results) == 12
    for key, (distance, count, motion) in results.items():
        assert distance >= 70 and count > 100 and motion >= 8, key
    print("PASS twelve Nature visitors, distinct movement and clear faces at 25 times")
finally:
    shutdown()
