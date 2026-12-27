"""Exercise paired animations and direct head strokes on an accelerated clock."""
from verify_support import d, js, start, shutdown, delay

d("settings", settings={"bubbles": False})
for key, parent in [("a", ""), ("b", "a")]:
    d("register", id=key, name=key.upper(), parent=parent, creature="astra",
      status="working", role="Test", task="Check visual interactions")
view = start()
try:
    delay(500)
    result = js("""
        const check=(v,m)=>{if(!v)throw Error(m)};
        const agents=state.agents;
        check(agents.length===2 && agents[0].color!==agents[1].color,'Repeated designs');
        const before=JSON.stringify([agents,state.messages,state.events]);
        const dims={w:900,h:720,ui:1};
        const stars=agents.map(a=>{
          const s=StellarArt.create(a,0);
          s.pos=Cosmos.position(a.id);
          check(s.pos&&!s.pos.pinned,'Automatic layout unavailable');
          s.visible=true;s.chatAt=-10;
          return s;
        });
        const c=document.createElement('canvas').getContext('2d');
        c.canvas.width=900;c.canvas.height=720;
        const words=[],outcomes=new Set(),starts=[];
        c.fillText=str=>words.push(str);
        const options={...prefs,expressions:true,speed:1,intensity:1,visits:true,explore:true};
        Exploration.sync(agents,[],0,{session:'test',messages:[],events:[]});
        const visits=window.StarVisits=StarVisits.create(StellarArt.random(719));
        const [a,b]=stars,other={id:'leader'},third={id:'third'};
        const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
        function frame(t,opt=options){
          stars.forEach(s=>s.screen={x:s.pos.x*dims.w,y:s.pos.y*dims.h,r:50});
          Exploration.frame(stars,t,dims,opt,{});
          visits.frame(stars,t,dims,opt,false);
          const count=words.length;
          visits.paint(c,dims);
          if(words.length>count){
            check(distance(a.screen,b.screen)<=220,'Stars spoke before they met');
            check(visits.linkOpacity(a,other)===0&&visits.linkOpacity(other,b)===0,
                  'Work links visible during speech');
          }
          return visits.busy(a);
        }
        let running=false,interrupted=false;
        for(let i=0;i<4400;i++){
          const t=i*.25,live=frame(t);
          if(live&&!running)starts.push(t);
          running=live;
          if(!live)continue;
          check(visits.busy(b)&&!Exploration.busy(a)&&!Exploration.busy(b),'Overlapping breaks');
          const end=visits.appearance(a).current+' '+visits.appearance(b).current;
          if(t-starts.at(-1)===6.5)outcomes.add(end);
          if(starts.length===2&&!interrupted){
             a.gesture={kind:'pat'};
             check(!frame(t+.01),'Interaction did not interrupt');
             a.gesture=null;interrupted=true;
          }
        }
        check(starts.length>=4&&starts.slice(1).every((t,i)=>t-starts[i]>=85),'Visit frequency '+starts);
        check(outcomes.size>=2&&interrupted,'Insufficient reactions');
        check(words.length&&words.every(w=>/^[01]{6}[?!]?$/.test(w)),'Speech should be binary only');
        check(!frame(1100,{...options,reduced:true}),'Reduced motion');
        check(!frame(1110,{...options,visits:false}),'Disabled');
        const seen=[],real=Cosmos.gesture;
        Cosmos.gesture=(...args)=>seen.push(args);
        for(const buttons of [1,0]){
          for(const [i,dx] of [-35,35,-35,35].entries()){
            Gestures.strokeHead(a,{x:a.screen.x+dx,y:a.screen.y-28},1111+i*.2,buttons);
          }
        }
        check(seen.length===1&&seen[0][1]==='pat','Pat or drag misread');
        Cosmos.gesture=real;

        // A saved position and a locked position are independent controls.
        // Mirror the flags Cosmos sets when it restores saved coordinates.
        const root=document.getElementById('frame');
        const wasImmersive=root.classList.contains('immersive');
        if(!wasImmersive)universeView();
        check(root.classList.contains('immersive'),'Universe view did not open');
        const placed=stars.map((s,i)=>{
          s.custom=true;s.pinned=false;
          s.pos={x:(230+420*i)/dims.w,y:355/dims.h};
          s.a={...s.a,...s.pos,pinned:false};
          return s.a;
        });
        const home=JSON.stringify(stars.map(s=>s.pos));
        const sync=t=>Exploration.sync(placed,[],t,{session:'placed',messages:[],events:[]});
        function waitForPair(t){
          for(let i=0;i<1200;i++){
            if(frame(t+i*.25)&&visits.busy(b))return t+i*.25;
          }
          throw Error('Two unpinned stars with saved positions never met');
        }
        const atHome=s=>distance(s.screen,{x:s.pos.x*dims.w,y:s.pos.y*dims.h})<1;
        function checkTrip(start,cancel){
          check(stars.every(atHome),'A star jumped as the visit started');
          let previous=stars.map(s=>({...s.screen}));
          let approaches=0,returns=0,closed=false;
          for(let i=1;i<=2840;i++){
            const age=i/40;
            if(cancel&&i===130)a.gesture={kind:'pat'};
            if(i===85){
              const person={...other,id:'outside',activity:'Editing a different task'};
              Exploration.sync([...placed,person],[],start+age,{session:'placed',
                messages:[{id:113,sender:'@user',targets:['outside']}],
                events:[{id:125,type:'progress',agent:'outside'}]});
            }
            const live=frame(start+age);
            if(cancel&&i===130){
              check(!live&&!visits.busy(b),'A head stroke did not end the conversation');
              a.gesture=null;
            }
            const step=Math.max(...stars.map((s,j)=>distance(s.screen,previous[j])));
            check(step<12,'Star jumped '+step+' pixels in 25 ms at '+age);
            if(step>.05){
              if(age<=3)approaches++;
              if(age>3)returns++;
            }
            previous=stars.map(s=>({...s.screen}));
            if(i===120){
              const gap=distance(a.screen,b.screen);
              check(live&&gap<=220&&gap>a.screen.r+b.screen.r,'Unexpected conversation spacing '+gap);
              check(visits.linkOpacity(a,other)===0&&visits.linkOpacity(other,b)===0,
                    'Work links visible behind a conversation');
              check(visits.linkOpacity(other,third)===1,'Unrelated work link faded');
              check(!visits.paintLink,'Breaks must not add a separate relationship line');
            }
            if(!live&&stars.every(atHome)){
              closed=true;
              break;
            }
          }
          check(approaches>8&&returns>8&&closed,'Pair did not glide out and return home');
          check(visits.linkOpacity(a,other)===1&&visits.linkOpacity(other,b)===1,
                'Conversation or faded work links persisted after return');
        }
        sync(1120);
        const met=waitForPair(1120);
        b.pinned=b.a.pinned=true;
        sync(met+.25);
        for(let i=1;i<=1200;i++){
          const t=met+i*.25;
          check(!frame(t)&&!visits.busy(b),'Pinned star in a pair');
          check(!Exploration.busy(b)&&!Exploration.available(b,t),'Pinned star moved or became eligible');
        }
        b.pinned=b.a.pinned=false;
        sync(met+301);
        const resumed=waitForPair(met+301);
        checkTrip(resumed,false);
        checkTrip(waitForPair(resumed+71),true);
        check(stars.every(s=>s.custom)&&JSON.stringify(stars.map(s=>s.pos))===home,'Saved placement changed');
        if(!wasImmersive)universeView();
        check(before===JSON.stringify([agents,state.messages,state.events]),'Changed work data');
        return [starts.length,Array.from(outcomes),seen];
    """)
    print('PASS quiet breaks, reactions, head strokes, drag, automatic and saved placement, full-screen, pin, unpin, approach, links and smooth return', result)
finally:
    shutdown()
