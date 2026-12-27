"""Exercise the snapshot queue, run-specific bubbles and long history without a live bridge."""
from verify_support import d, delay, end, js, shutdown, start, sync, wait_for


def join():
    d('register', id='primary', name='Astra', role='Coordinator',
      status='working', task='Repeat task', public_summary='Checking the same item.')


join()
view = start()
try:
    wait_for("!document.querySelector('#thought').hidden")
    js("$('#thought').dispatchEvent(new Event('pointerenter'))")
    end()
    sync()
    join()
    sync()
    wait_for("$('#thought').hidden", 1)
    wait_for("!$('#thought').hidden", 6)
    wait_for("state.bubbleHistory.length===2", 5)
    assert js("return new Set(state.bubbleHistory.map(b=>b.board)).size") == 2
    print('PASS held work bubbles expire on departure and can repeat in a new run')

    js("""
        const original = call;
        const deferred = window.probe = {queue:[], snapshots:0, done:0};
        call = (op, args) => {
            if (op !== 'snapshot') return original(op,args);
            deferred.snapshots++;
            return new Promise(resolve => deferred.queue.push(resolve));
        };
        for(let n=0;n<12;n++)refresh(true).then(()=>deferred.done++);
    """)
    assert js("return probe.snapshots === 1")
    js("probe.queue.shift()(null)")
    wait_for("probe.snapshots === 2")
    js("probe.queue.shift()(null)")
    wait_for("probe.done === 12")
    print('PASS concurrent refresh requests use one pending read plus one follow-up')

    result = js("""
        const agent={id:'a',board:'live',status:'working'};
        const old={id:'old',ended:10}, live={id:'live',ended:null};
        let reads=0;
        const messages=Array.from({length:10000},(_,id)=>({
            id, board:id<9900?'old':'live', sender:id%2?'a':'b',
            targets:[id%2?'b':'a'], reply:id-1, text:'Test'
        }));
        const snapshot={session:'isolated',agents:[agent],boards:[old,live],messages:
          new Proxy(messages,{get(target,key){
            if(typeof key==='string'&&/^\\d+$/.test(key))reads++;
            return target[key];
          }})};
        const index=Conversations.forSnapshot(snapshot);
        const current=index.run('live').shared;
        const before=reads;
        for(const m of current){
            if(index.parentOf(m)?.id!==m.id-1)throw Error('Parent missing');
            if(m.id!==9999&&index.answersTo(m).length!==1)throw Error('Reply missing');
        }
        return [current.length,before,reads-before,index===Conversations.forSnapshot(snapshot)];
    """)
    assert result == [100, 10000, 0, True], result
    print('PASS 10,000 posts indexed once. Resolving 100 visible posts made no further history scans.')
finally:
    shutdown()
