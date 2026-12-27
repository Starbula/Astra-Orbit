"""Exercise each conversation ending in the real renderer on a synthetic clock."""
from verify_support import d, js, shutdown, start, wait_for


SCENARIOS = """
    const dims={w:900,h:720,ui:1};
    const opt={...prefs,reduced:false,expressions:true,speed:1,intensity:1,visits:true,explore:true};
    const leader={id:'outside'},factory=window.StarVisits;
    const before=JSON.stringify(state);
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    function exercise(kind,outcome,moods,homeTime){
      let age=-25;
      const check=(v,msg)=>{if(!v)throw Error(kind+' at '+age+'s: '+msg)};
      const homes=[{x:230,y:355},{x:650,y:355}];
      const stars=state.agents.map((a,i)=>{
        const s=StellarArt.create(a,0);
        s.visible=true;s.chatAt=-10;
        s.pos={x:homes[i].x/dims.w,y:homes[i].y/dims.h};
        return s;
      });
      const [a,b]=stars,saved=JSON.stringify(stars.map(s=>s.pos));
      const project=()=>stars.forEach((s,i)=>s.screen={...homes[i],r:50});
      // The first two draws choose the start time and first speaker.
      // Further draws of zero give the earliest possible repeat attempt.
      const draws=[0,0,outcome];
      const visits=window.StarVisits=factory.create(()=>draws.shift()??0);
      Exploration.sync(state.agents,[],0,{session:kind,events:[],messages:[]});
      project();
      // Establish eligibility once, then isolate the scene from solo walks.
      Exploration.frame(stars,0,dims,opt,{});
      const atHome=()=>stars.every((s,i)=>distance(s.screen,homes[i])<.1);
      const linked=value=>visits.linkOpacity(a,leader)===value&&visits.linkOpacity(leader,b)===value;
      let meeting,furthest=0,nextMeeting=null,lag=null;
      const samples=[];
      const end=kind==='angry'?150:homeTime;
      for(let tick=0;tick<=(25+end)*20;tick++){
        const t=tick/20;
        age=t-25;
        project();
        visits.frame(stars,t,dims,opt,false);
        const busy=visits.busy(a);
        check(busy===visits.busy(b),'only one star in the scene');
        if(age<0){check(!busy&&atHome(),'early start');continue}
        if(age===0)check(busy,'pair did not start');
        const gap=distance(a.screen,b.screen);
        if(age===2)meeting=stars.map(s=>({...s.screen}));
        if(age===3||age===9){
          // Pan far enough for one home to leave the viewport, once
          // while conversing and once during the reaction afterwards.
          const before=stars.map(s=>({...s.screen}));
          const cam={x:1.05,y:.35,z:1};
          const dx=(.5-cam.x)*dims.w,dy=(.5-cam.y)*dims.h;
          project();
          for(const s of stars){s.screen.x+=dx;s.screen.y+=dy}
          visits.frame(stars,t,dims,opt,{agent:null,moved:true},cam);
          check(stars.every((s,i)=>visits.busy(s)&&
            distance(s.screen,{x:before[i].x+dx,y:before[i].y+dy})<.001),
            'camera drag interrupted or displaced visit');
          project();visits.frame(stars,t,dims,opt,false);
          check(stars.every((s,i)=>distance(s.screen,before[i])<.001),'returning camera changed visit');
        }
        if(age>=2&&age<=6){
          check(busy&&linked(0),'missing conversation or visible work links');
          check(gap>100&&gap<=220,'wrong conversation spacing');
          check(stars.every((s,i)=>distance(s.screen,meeting[i])<.1),'moved while speaking');
        }
        if(age===6.5){
          const faces=stars.map(s=>visits.appearance(s)?.current).join('/');
          check(faces===moods,'expected '+moods+', saw '+faces);
        }
        if(kind==='happy'&&age>=8&&age<=67.5){
          check(busy&&linked(0),'follow ended early or showed work links');
          check(gap>100&&gap<300,'pair overlapped or separated during follow');
          samples.push(stars.map(s=>({...s.screen})));
        }
        if(age<homeTime)check(busy&&linked(0),'left early or restored work links while away');
        if(kind==='angry'&&age>=7&&age<homeTime)furthest=Math.max(furthest,gap);
        if(age===homeTime){
          check(!busy&&atHome()&&linked(1),'did not restore homes and work links');
          check(stars.every(s=>!visits.appearance(s)),'residual expression');
        }
        if(age>homeTime&&busy){nextMeeting=age;break}
      }
      if(kind==='happy'){
        // Both participants must travel throughout the minute, not simply
        // linger beside one another at the original meeting point.
        for(let i=0;i<2;i++){
          for(let n=0;n<samples.length-199;n+=200){
            const start=samples[n][i];
            check(samples.slice(n+1,n+200).some(p=>distance(start,p[i])>5),'stationary during follow');
          }
        }
        // Compare travelled offsets, excluding the entry and exit easing.
        // A trailing star should match the leader's earlier turns more
        // closely than the leader's current position.
        const relative=(p,i)=>({x:p[i].x-meeting[i].x,y:p[i].y-meeting[i].y});
        const errors=Array.from({length:41},(_,delay)=>samples.slice(120,-80).reduce((sum,p,n)=>
          sum+distance(relative(p,1),relative(samples[n+120-delay],0)),0));
        lag=errors.indexOf(Math.min(...errors))/20;
        check(lag>0&&lag<2&&Math.min(...errors)<errors[0]*.6,'no clear delay in following');
      }
      if(kind==='angry'){
        check(furthest>distance(...homes),'never moved farther apart than home');
        check(nextMeeting>=homeTime+120&&nextMeeting<=homeTime+124,'wrong cooldown, next visit '+nextMeeting);
      }
      check(JSON.stringify(stars.map(s=>s.pos))===saved,'changed saved positions');
      check(JSON.stringify(state)===before,'changed work data');
      return {kind,moods,homeTime,nextMeeting,lag};
    }
    try{
      return [exercise('neutral',.17,'confused/proud',9.5),
              exercise('angry',.09,'angry/angry',16),
              exercise('happy',.01,'giggly/joyful',69.5)];
    }finally{
      window.StarVisits=factory;
    }
"""


if __name__ == "__main__":
    d("settings", settings={"bubbles": False})
    for key, parent in (("a", ""), ("b", "a")):
        d("register", id=key, parent=parent, name=key.upper(), status="working", task="Observe a break")
    try:
        start()
        wait_for("!document.hidden && !offline && state.agents.length===2 && document.getElementById('shade').hidden")
        print("PASS conversation endings and unchanged work data", js(SCENARIOS))
    finally:
        shutdown()
