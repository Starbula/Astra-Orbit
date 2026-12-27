"""Render real solo break effects using a disposable worker and no user gestures."""
from verify_support import d, js, start, shutdown, wait_for

try:
    # Disable the independent work_bubble display receipt in this snapshot test.
    d('settings',settings={'bubbles':False,'flybys':False,'visits':False,'walkFrequency':'frequent'})
    d('register',id='test',name='Interface',status='working',task='Solo play test')
    start()
    before=d("snapshot")
    result=js("""
      const expect=(v,m)=>{if(!v)throw Error(m)};
      const sets={homebody:'nature',observer:'nature',explorer:'magic',playful:'toys',patrol:'toys'};
      const kinds=new Set(), groups=new Set();
      const cv=document.createElement('canvas');cv.width=cv.height=320;
      const c=cv.getContext('2d',{willReadFrequently:true});
      const s={color:'#ffd1fc',screen:{x:160,y:160,r:43}};
      for(const [style,first] of Object.entries(sets)){
        const all=new Set();
        for(let i=0;i<80;i++){
          const toy=Gestures.pickSolo(style,157,i);
          expect(!bootInfo.gestureEffects[toy.kind], 'A rapport gesture was selected');
          expect(i||toy.category===first,'Unexpected favourite for '+style);
          expect(StellarArt.poses[toy.mood],'Missing expression for '+toy.kind);
          all.add(toy.category);groups.add(toy.category);
          if(kinds.has(toy.kind))continue;
          kinds.add(toy.kind);
          c.clearRect(0,0,320,320);
          Gestures.paint(c,s,2.2,prefs,{...toy,start:0,duration:5});
          expect(c.getImageData(0,0,320,320).data.some(n=>n!==0),'No pixels for '+toy.kind);
          expect(!s.gesture,'Touched the manual gesture');
        }
        expect(all.size===4,'A category was missing');
      }
      expect(Gestures.pickSolo('still',10,1)===null,'Still star moved');
      // Only accelerate the scheduler's time. Keep the actual canvas painter.
      const scheduler=Exploration.frame,paint=Gestures.paint;
      window.soloRendered=false;
      let offset=0;
      Exploration.frame=(stars,t,...args)=>{
        if(!Exploration.solo(stars[0]))offset+=1.8;
        return scheduler(stars,t+offset,...args);
      };
      Gestures.paint=(c,s,t,opt,effect)=>{
        if(!s.gesture && effect?.duration===5){
          window.soloRendered=BreakStatus.read(s.a)?.label==='Playing';
          return paint(c,s,t+offset,opt,effect);
        }
        return paint(c,s,t,opt,effect);
      };
      return [kinds.size,groups.size]
    """)
    wait_for("window.soloRendered", timeout=20)
    after=d("snapshot")
    for key in ("messages","events","settings","agents"):
        if before[key]!=after[key]:
            if key=='agents':
                print('Changed worker fields:',[k for k,v in before[key][0].items() if after[key][0][k]!=v])
            elif key=='events':
                print('Events:',[row['type'] for row in after[key][len(before[key]):]])
            raise AssertionError(key)
    print("PASS solo play in actual canvas, all categories, no message, work or rapport changes",result)
finally:
    shutdown()
