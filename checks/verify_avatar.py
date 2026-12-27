"""Exercise profile pictures with a synthetic wide image in a disposable Qt store."""
import base64
from unittest.mock import patch
from pathlib import Path
from PySide6.QtGui import QImage, QColor
from verify_support import d, js, start, shutdown, wait_for, sync, storage, temp
import host


def pick(path):
    with patch.object(host.QFileDialog, 'getOpenFileName', return_value=(str(path), '')):
        js("$('#choosePicture').click()")
        wait_for("!$('#choosePicture').disabled")


def apply():
    js("$('#dialog footer .primary').click()")
    wait_for("$('#shade').hidden")
    sync()


file=Path(temp.name)/'test.png'
image=QImage(240,80,QImage.Format_RGB32)
image.fill(QColor('red'))
for x in range(80,160):
    for y in range(80):
        image.setPixelColor(x,y,QColor('blue'))
image.setText('note','private test metadata')
assert image.save(str(file))
d('register',id='peer',name='Review',task='Check avatar',status='working')
d('send',sender='@user',targets=['peer'],text='Test picture')
start()
try:
    js("select('peer');settings()")
    bad=Path(temp.name)/'invalid.png'
    bad.write_bytes(b'not a PNG')
    pick(bad)
    assert not js("return !!$('.pictureSwatch img')")
    pick('')
    assert not js("return !!$('.pictureSwatch img')")
    pick(file)
    wait_for("$('.pictureSwatch img')?.naturalWidth===128")
    assert not storage.profile_picture()
    js("closeDialog();settings()")
    assert not js("return !!$('.pictureSwatch img')")
    pick(file)
    apply()
    wait_for("$('#user img')?.naturalWidth===128 && $('.ac-out img')?.naturalWidth===128")
    picture=storage.profile_picture()
    raw=base64.b64decode(picture.split(',')[1])
    assert b'private test metadata' not in raw
    crop=QImage.fromData(raw)
    assert crop.height()==crop.width()==128
    assert crop.pixelColor(1,1).blue()==255
    assert picture not in str(d('snapshot'))
    assert js("return TeamBoard.card(state.messages.find(m=>m.sender==='@user')).querySelector('.profileIcon img').src===bootInfo.picture")
    file.unlink()
    js("window.savedPhoto=null;call('boot').then(b=>window.savedPhoto=b.picture)")
    wait_for("savedPhoto && savedPhoto===$('#user img').src")
    js("settings();$('#removePicture').click()")
    apply()
    assert not storage.profile_picture() and js("return !!$('#user .moon') && !$('.ac-out img')")
    js("""settings();const field=$('[data-field=avatar]');field.value='Initial';field.onchange()""")
    apply()
    assert js("return $('#user .profileIcon').textContent===prefs.display[0]")
    print('PASS local crop, preview, cancellation, metadata removal, reload, chat, reset and snapshot isolation')
finally:
    shutdown()
