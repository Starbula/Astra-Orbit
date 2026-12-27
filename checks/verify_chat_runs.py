"""Run boundaries, including two consecutive assignments under the same ID."""
from verify_support import d, delay, js, shutdown, start, end, root, sync
out=root/'captures';out.mkdir(exist_ok=True)
def register(task):
    d('register',id='primary',name='Astra',role='Coordinator',creature='astra',task=task,activity='Testing the new chat layout',mood='focused',reason='Checking the current team.',status='working')
def from_worker(text):
    return d('send',sender='primary',targets=['@user'],text=text)['id']
register('Earlier run')
old=from_worker('Previous conversation')
d('send',sender='@user',group=True,targets=['primary'],text='Earlier team')
group_old = d('send', sender='primary', group=True, targets=['@user'], text='Earlier team note')['id']
view = start()
try:
    js("select('primary');$('.ac-input').value='old draft';$('.ac-input').dispatchEvent(new Event('input'))")
    assert js("return $('.ac-thread').textContent.includes('Previous conversation')")
    assert js("return agent('primary').newGroup === 1 && state.unread === 1")
    end();sync()
    register('Latest run')
    new=from_worker('The new conversation belongs to this team.')
    sync()
    assert js("return !$('.ac-thread').textContent.includes('Previous conversation')&&$('.ac-input').value===''&&$('.ac-thread').textContent.includes('belongs to this team')")
    assert js("return $('.rowState').textContent.includes('Testing')")
    assert js("""return ['Testing','Building','Reviewing','Editing','Researching','Planning'].every(t=>phaseOf({status:'working',activity:t+' this version'})===t.toLowerCase())""")
    assert js("return state.unread===0 && agent('primary').newGroup===0"), "Old team badge still lit"
    js("select('@swarm')")
    assert js("return !$('.ac-thread').textContent.includes('Earlier team')")
    group_new = d('send', sender='primary', group=True, targets=['@user'], text='Current team note')['id']
    sync()
    assert js("return state.unread === 1 && agent('primary').newGroup === 1")
    d('read',id='@swarm',ids=[group_new],through=group_new)
    d('read',id='primary',ids=[new],through=new)
    ack={m['id']:m['acked'] for m in d('snapshot')['messages']}
    assert '@user' not in ack[group_old] and '@user' in ack[group_new],ack
    assert '@user' not in ack[old] and '@user' in ack[new],ack
    js("select(null);$('#history').click();if($('#past').hidden)$('#history').click();$('.runFolder .runEntry').click();$('.runFolder .runChild:nth-child(3)').click()")
    assert js("return $('#boardList').textContent.includes('Previous conversation')&&!$('#boardList').textContent.includes('belongs to this team')")
    js("TeamBoard.close();select('primary')")
    delay(1050)
    view.grab().save(str(out/'chat14.png'))
    print('PASS run-specific direct messages, drafts, group, read receipts, private history and work states')
finally:
    shutdown()
