"""Offscreen toy drawing checks. Exercise three sizes without a real session."""
from verify_support import js, shutdown, start

start()
try:
    result = js("""
    const cv=document.createElement('canvas');
    const c=cv.getContext('2d',{willReadFrequently:true}),results={};
    for(const [kind,[label,mood,path]] of Object.entries(StarToys.options)){
      if(!StarToys.has(kind)||!StellarArt.poses[mood]||!new Path2D(path))throw Error(kind);
      if(StarPlay.has(kind)||StarNature.has(kind)||StarReactions.has(kind))throw Error('Repeated kind '+kind);
      for(const r of [18,36,64]){
        cv.width=cv.height=6*r;
        let nearest=Infinity,pixels=0;
        const samples=new Set();
        for(let i=1;i<=15;i++){
          c.clearRect(0,0,cv.width,cv.height);
          c.save();c.translate(3*r,3*r);
          c.strokeStyle='#010101';c.lineWidth=2;c.globalAlpha=.75;
          StarToys.paint(c,kind,r,i/16,'#bf94ff');
          if(c.getTransform().a!==1||c.getTransform().e!==3*r||c.lineWidth!==2||
             c.strokeStyle!=='#010101'||c.globalAlpha!==.75)throw Error(kind+' changed the canvas state');
          c.restore();
          const data=c.getImageData(0,0,cv.width,cv.height).data;
          let sample=0;
          for(let j=3;j<data.length;j+=4)if(data[j]>44){
            const p=j>>2;
            const dx=p%cv.width+.5-3*r,dy=Math.floor(p/cv.width)+.5-3*r;
            nearest=Math.min(nearest,dx*dx+dy*dy);
            sample+=p*data[j-1];pixels++;
          }
          samples.add(sample);
        }
        results[kind+' '+r]=[Math.round(100*Math.sqrt(nearest)/r),pixels,samples.size];
      }
    }
    return results;
    """)
    assert len(result)==36
    for name, (clear, pixels, changes) in result.items():
        assert clear>=70 and pixels>240 and changes>=5, (name, clear, pixels, changes)
    print("PASS 12 toys, 3 sizes, 15 frames each, motion, face clearance and canvas state")
finally:
    shutdown()
