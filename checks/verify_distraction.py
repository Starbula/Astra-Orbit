"""Run the actual chat and a controlled clock in an offscreen, disposable store."""

from verify_support import d, delay, js, shutdown, start, post, sync
d('register', id='primary', name='Astra', task='Test focus cue',
  status='working', mood='happy', reason='Checking direct messages.')
d('register', id='other', name='Other', task='Test separate chat', status='working')
view = start()
try:
    js("select('primary')")
    for i in range(4):
        d('send', sender='@user', targets=['primary'], text='Direct '+str(i))
    post(2)
    d('send', sender='@user', targets=['other'], text='Elsewhere')
    d('send', sender='other', targets=['primary'], text='Peer')
    sync()
    assert js("return !Distraction.active('primary')&&!$('#distractionNotice')")
    d('send', sender='@user', targets=['primary'], text='Fifth')
    sync()
    assert js("""return Distraction.active('primary')&&!Distraction.active('other')&&
      $('#distractionNotice').textContent.includes('Simulated')&&
      $('#active .hasDistraction').dataset.id==='primary'&&
      agent('primary').mood==='happy'&&agent('primary').status==='working'""")
    for args in ["'other'", "'@swarm'", "'primary','profile'", "null"]:
        assert js("select("+args+");return !$('#distractionNotice')")
        assert js("select('primary');return $('#distractionNotice')?.dataset.agent==='primary'")
    assert js("$('#distractionNotice button').click();render();return !Distraction.active('primary')&&!$('#distractionNotice')&&!$('.hasDistraction')")
    d('send', sender='@user', targets=['primary'], text='Still allowed')
    sync()
    assert js("return !$('#distractionNotice')&&state.messages.at(-1).text==='Still allowed'")
    print('PASS direct threshold, group and peer exclusion, selection, profile, dismissal and continued chat')

    # Exercise the timer without waiting a real minute or writing test times.
    result=js("""
      const original=Date.now, outcomes=[];
      try{
        let now=1000000;
        Date.now=()=>now;
        const a={id:'primary',started:940,status:'working'};
        const messages=[940,950,960,970,999].map((time,id)=>({time,id,sender:'@user',targets:['primary']}));
        const test={session:'clock',agents:[a],messages};
        function check(snapshot=test,preview=false){
          Distraction.sync(snapshot,preview);outcomes.push(Distraction.active('primary'));
        }
        check(); // First is exactly 60 seconds old.
        messages[0].time=941;check();
        now=1045000;check(); // Four messages have left the rolling count.
        messages.push({...messages[0],time:1044,id:5});check();
        now=1103999;check();now=1104000;check();
        now=1000000;messages.pop();
        check({...test,agents:[{...a,started:942}]});
        check({...test,agents:[{...a,status:'waiting'}]});
        check(test,true);
        check();check({...test,session:'other',messages:[]});
        check();check({...test,agents:[]});
        check();check({...test,agents:[{...a,status:'disconnected'}]});
        check({...test,sessions:[{id:'clock',archived:true}]});
        return outcomes;
      } finally {Date.now=original;Distraction.sync(state,false)}
    """)
    assert result == [False,True,True,True,True,False,False,False,False,True,False,True,False,True,False,False],result
    print('PASS expiry, extension, pre-start, preview, session change, archive and departure')
finally:
    shutdown()
