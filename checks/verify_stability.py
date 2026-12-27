"""Preserve the home coordinates of visible stars when the team changes."""
from verify_support import d, js, start, shutdown, sync


def register(key):
    d('register', id=key, name=key, parent='lead', status='working', task='Layout test')


def homes():
    return js("return ['lead','left','right'].map(id=>Cosmos.position(id))")


def stable(stage, expected, count):
    sync()
    current = js("return active().map(a=>({id:a.id,...Cosmos.position(a.id)}))")
    assert len(current) == count, (stage, current)
    assert {'lead', 'left', 'right'} <= {p['id'] for p in current}, (stage, current)
    assert len({(p['x'], p['y']) for p in current}) == count, (stage, current)
    positions = homes()
    assert positions == expected, (stage, expected, positions)
    return {p['id']: p for p in current}


d('register', id='lead', name='Astra', role='Coordinator', status='working', task='Layout')
# Put the departing worker first so both later siblings would shift slots
# if the entire formation were rebuilt by roster index.
for name in ['fourth', 'left', 'right']:
    register(name)
start()
try:
    original = homes()
    assert len({(p['x'], p['y']) for p in original}) == 3
    assert all(not p['pinned'] for p in original)
    d('disconnect', id='fourth', text='Check departure')
    stable('departure', original, 3)
    register('fourth')
    stable('rejoin', original, 4)
    d('complete', id='fourth', text='Check replacement')
    stable('completion', original, 3)
    register('newcomer')
    joined = stable('join', original, 4)
    for _ in range(4):
        assert stable('refresh', original, 4) == joined

    # A deliberate drag into the central star's ordinary clearance zone
    # should affect only the dragged star, even on the following refresh.
    near = dict(x=original[0]['x'] + .1, y=original[0]['y'], pinned=False)
    d('customize', id='newcomer', custom=near)
    moved = stable('drag near coordinator', original, 4)
    assert moved['newcomer'] == dict(id='newcomer', **near)
    assert stable('refresh after drag', original, 4) == moved
    d('customize', id='newcomer', custom={'x': None, 'y': None})
    reset = stable('clear drag', original, 4)
    assert reset['newcomer'] != moved['newcomer']

    # Dragging without a pin and explicitly pinning must both survive fresh
    # snapshots, including when there is no departure animation.
    saved = [original[0], dict(x=.16, y=.53, pinned=False), dict(x=.85, y=.66, pinned=True)]
    for key, position in zip(('left', 'right'), saved[1:]):
        d('customize', id=key, custom=position)
    d('settings', settings={'reduced': True})
    stable('saved coordinates', saved, 4)
    d('disconnect', id='newcomer', text='Check immediate removal')
    stable('saved departure', saved, 3)
    register('newcomer')
    restored = stable('saved return', saved, 4)
    for _ in range(4):
        assert stable('saved refresh', saved, 4) == restored

    # The vacated automatic slot can be claimed by a new worker. Returning
    # must find another slot without displacing the new occupant.
    vacant = restored['newcomer']
    d('disconnect', id='newcomer', text='Vacate this slot')
    stable('vacate', saved, 3)
    register('occupant')
    d('customize', id='occupant', custom=dict(x=vacant['x'], y=vacant['y'], pinned=False))
    occupied = stable('occupy slot', saved, 4)
    register('newcomer')
    after = stable('return to occupied slot', saved, 5)
    assert after['occupant'] == occupied['occupant']
    assert stable('refresh after return', saved, 5) == after
    print('PASS stable positions on departure, rejoin, replacement, central drag, reset, refresh and occupied return')
finally:
    shutdown()
