"""Measure panel widths, native frame flags and activity decay on a local test view."""
from verify_support import d, delay, js, shutdown, start, app
from window_snap import half, RESIZABLE, GWL_STYLE
from PySide6.QtCore import QRect,QPoint
import ctypes
from ctypes import wintypes
for w in [1280,1920,2559]:
    area=QRect(-w,0,w,1038)
    a=half(area,QPoint(-w,440));b=half(area,QPoint(-1,440))
    assert not a.intersects(b) and a.united(b)==area
    assert half(area,area.center()) is None and half(area,area.topLeft()) is None
d('register',id='primary',name='Astra',role='Coordinator',creature='astra',status='working',task='Checking window layout')
d('send',sender='@user',targets=['primary'],text='Can we give the stars more room?')
view = start()
try:
    if app.platformName()=='windows':
        style=ctypes.windll.user32.GetWindowLongW(wintypes.HWND(int(view.winId())),GWL_STYLE)
        print('Native resize and snap styles',hex(style))
        assert (style & RESIZABLE)==RESIZABLE
    js("select('primary')")
    for w,h in [(2557,1392),(1280,1392),(960,1030),(640,690),(880,550)]:
        view.resize(w,h);delay(410)
        result=js("""return ['#messages','#sky','#right','.ac-input'].map(id=>$(id).getBoundingClientRect().width)""")
        print(w,result);assert min(result)>55
        if w==2557:assert result[1]>w*.55
    ticks=js("""agent('primary').workTimes=[95,96,97,98];
     return [100,130,147,159,165].map(t=>{activityMeter(t);return +$('#activityToggle i').dataset.level})""")
    print('Meter',ticks);assert ticks[0]==4 and ticks[-1]==0 and len(set(ticks))>=4
    print('PASS layout, split on either side and activity decay')
finally:
    shutdown()
