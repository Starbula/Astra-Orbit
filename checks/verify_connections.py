"""Exercise real links() using controlled timestamps and synthetic coordination."""
from verify_support import js, start, shutdown


def check():
    js("""
      const saved=state,now=Date.now()/1000;
      const check=(ok,name)=>{if(!ok)throw Error(name)};
      const a=(id,parent='root',board='one')=>({id,parent,board,status:'working',started:now-120});
      const root=a('root',null),left=a('left'),right=a('right'),other=a('other',null,'two');
      const pair=(x='left',y='right')=>links().find(l=>l.from===x&&l.to===y||l.from===y&&l.to===x);
      const msg={sender:'left',targets:['right'],board:'one',time:now-2};
      const report={type:'praise',source:'agent',agent:'root',details:'left',time:now-1,text:'Clear tests'};
      try{
        state={session:'isolated',agents:[root,left,right,other],messages:[],events:[],
               boards:[{id:'one',root:'root',started:now-150},{id:'two',root:'other'}]};
        check(!pair(),'idle siblings');
        left.workTimes=[now-8];right.workTimes=[now-5];
        const quiet=pair();
        check(quiet.sibling&&!quiet.time&&!quiet.signals.length&&quiet.expires===(now-8)*1000+45000,'quiet sibling');
        right.workTimes=[now-49];check(!pair(),'expired sibling');
        state.messages=[msg,{...msg,sender:'right',targets:['left'],time:now-1}];
        state.events=[{...report,type:'collaboration',agent:'left'}];
        check(pair().signals.length===2&&pair().from==='right'&&!pair().sibling,'bidirectional delivery');
        for(const patch of [{board:'two'},{sender:'@user'},{time:now-20},{time:now+2}]){
          state.messages=[{...msg,...patch}];check(!pair(),'invalid message');
        }
        state.messages=[{...msg,targets:['other']}];
        check(!pair('left','other'),'cross-board contact');
        state.messages=[];
        for(const type of ['praise','correction']){
          state.events=[{...report,type}];
          const feedback=pair('root','left');
          check(!feedback.time&&feedback.signals[0]?.kind==='update'&&feedback.signals[0].from==='root','feedback direction');
          check(!pair('root','right').signals.length,'feedback spill');
        }
        state.events=[report,{...report,type:'reconnected',agent:'left'}];
        check(!pair('root','left').signals.length,'rejoined worker');
        state.events=[{...report,type:'handoff',agent:'left',details:'right'}];
        check(!pair().time&&pair().signals[0]?.kind==='update','handoff');
        state.events=[];left.collaborators=['right'];
        check(!pair().time&&!pair().expires,'durable collaboration');
        state.agents=[root,...Array.from({length:120},(_,i)=>({...a('w'+i),workTimes:[now-4]}))];
        const edges=links();
        check(edges.length<=Math.ceil(121*1.4)&&edges.every(e=>!e.signals.length&&!e.time),'bounded affiliation');
      }finally{state=saved}
    """)
    print('PASS quiet siblings, current handoffs, feedback, expiry, rejoin and run boundaries')


if __name__ == '__main__':
    start()
    try:
        check()
    finally:
        shutdown()
