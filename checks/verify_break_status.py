"""Check that animated break labels are local, reversible and visible."""
from verify_support import d, js, shutdown, start, wait_for


def check_breaks():
    js("""
      select('a','profile');
      const original=CanvasRenderingContext2D.prototype.fillText;
      window.skyChecks=new Set();
      CanvasRenderingContext2D.prototype.fillText=function(text,...args){
        if(text==='Wandering'||text==='Napping')skyChecks.add(text);
        return original.call(this,text,...args);
      };
      // Accelerate only the time passed to the real solo animation. Opening
      // a worker's profile should still allow their next walk and nap.
      const frame=Exploration.frame;
      window.restoreTiming=()=>{
        Exploration.frame=frame;
        CanvasRenderingContext2D.prototype.fillText=original;
      };
      let offset=0;
      Exploration.frame=(stars,t,...args)=>{
        offset+=.5;
        return frame(stars,t+offset,...args);
      };
    """)
    wait_for("skyChecks.has('Wandering') && skyChecks.has('Napping') && !!$('#hero .breakTag')", timeout=15)
    return js("""
      Cosmos.suspend();restoreTiming();
      const before=JSON.stringify(state);
      const check=(v,msg)=>{if(!v)throw Error(msg)};
      const e=Exploration,factory=StarVisits;
      const opt={...prefs,reduced:false,explore:true,visits:true,expressions:true,intensity:1,speed:1};
      const dims={w:900,h:720,ui:1};
      const stars=['a','b'].map(id=>({...StellarArt.create(agent(id),0),visible:true,chatAt:-10}));
      const project=()=>stars.forEach((s,i)=>s.screen={x:230+420*i,y:355,r:50});
      const [a,b]=stars;
      const tags=new Map();
      function verify(s,label){
        const row=document.querySelector('#active [data-id="'+s.id+'"] .rowState');
        const tag=row.querySelector('.breakTag');
        check((tag?.textContent||'')===label,'wrong row label '+label+' / '+tag?.textContent);
        const ordinary=row.querySelector('.dot');
        check(!!ordinary.offsetWidth===!label,'work icon not restored or still visible');
        if(label){
          check(tag.querySelector('svg')?.getBoundingClientRect().width>0,'missing icon');
          check(tag.title.includes(publicState(s.a)),'missing real status in tooltip');
          tags.set(label,[tag.style.color,tag.querySelector('path').getAttribute('d')]);
        }
        if(selected===s.id){
          check(($('#hero .breakTag')?.textContent||'')===label,'panel label '+label);
          check($('#hero .state').innerText.includes(publicState(s.a)),'panel lost real status');
        }
      }
      function scene(name,rng){
        const random=[0,0,rng];
        window.StarVisits=factory.create(()=>random.shift()??0);
        e.sync(state.agents,[],0,{session:name,events:[],messages:[]});
        project();e.frame(stars,0,dims,opt,{});
        for(let t=0;t<=25;t++){project();StarVisits.frame(stars,t,dims,opt,false)}
        BreakStatus.sync(stars);
        verify(a,'Meeting up');
      }
      function step(t){
        project();StarVisits.frame(stars,t,dims,opt,false);
        BreakStatus.sync(stars);
      }
      for(const kind of ['events','messages']){
        scene(kind,.01);
        step(28);verify(a,'Chatting');verify(b,'Chatting');
        const item=kind==='events'?{agent:'a',type:'progress'}:{sender:'@user',targets:['a']};
        e.sync(state.agents,[],28,{session:kind,[kind]:[{id:1,...item}]});
        step(28.1);verify(a,'');verify(b,'');
      }
      scene('happy',.01);
      for(let t=26;t<95;t++){
        step(t);
        if(t===36){verify(a,'Leading');verify(b,'Following')}
        if(t===93)verify(a,'Returning');
      }
      step(95);verify(a,'');verify(b,'');
      scene('angry',.09);
      for(let t=26;t<=41;t++){
        step(t);
        if(t===35)verify(a,'Cooling off');
      }
      verify(a,'');verify(b,'');
      e.sync([a.a],[],0,{session:'solo'});
      for(let t=0;t<170;t+=.25){
        project();e.frame([a],t,dims,opt,{});
        BreakStatus.sync([a]);
        if(e.napping(a))verify(a,'Napping');
        else if(e.solo(a))verify(a,'Playing');
        else if(e.phase(a))verify(a,'Wandering');
      }
      e.frame([a],170,dims,{...opt,reduced:true},{});
      BreakStatus.sync([a]);verify(a,'');
      // No random flyby is needed to exercise the two visitor labels.
      const phase=e.phase;
      for(const [key,label] of [['watch','Watching'],['chase','Chasing']]){
        e.phase=()=>key;BreakStatus.sync([a]);verify(a,label);
      }
      e.phase=phase;BreakStatus.sync([a]);verify(a,'');
      const styles=Array.from(tags.values());
      check(tags.size===11&&[0,1].every(i=>new Set(styles.map(v=>v[i])).size===tags.size),'icon or colour reused');
      check(JSON.stringify(state)===before,'worker data changed');
      return Array.from(tags.keys());
    """)


if __name__ == '__main__':
    d('settings',settings={'bubbles':False,'flybys':False,'visits':False})
    for key,name,parent in [('a','Verification',''),('b','Bridge','a')]:
        d('register',id=key,parent=parent,name=name,status='working',task='Test labels',
          mood='focused',reason='Checking the display')
    try:
        start()
        print('PASS temporary break labels, message and work interruptions',check_breaks())
    finally:
        shutdown()
