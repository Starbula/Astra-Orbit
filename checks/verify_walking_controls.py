"""Test real settings and agent controls against a temporary session."""
from verify_support import d, delay, js, root, shutdown, start, wait_for

try:
    d("register", id="primary", name="Interface", status="working", task="Check controls")
    window = start()
    assert js("return prefs.walkFrequency==='occasional'")
    js("settings()")
    js("""const menu=$('[data-field=walkFrequency]');
      menu.value='rare';
      const toys=$('[data-field=soloPlay]');
      if(!toys.checked)throw Error('Expected optional play on by default');
      toys.click();
      $('#dialog footer .primary').click()""")
    wait_for("$('#shade').hidden && prefs.walkFrequency==='rare'")
    assert d("snapshot")["settings"]["walkFrequency"] == "rare"
    assert d("snapshot")["settings"]["soloPlay"] is False
    js("select('primary','profile');customise(agent('primary'))")
    assert js("return $('[data-field=walkStyle]').options.length===7")
    js("""const style=$('[data-field=walkStyle]');
      style.value='patrol';style.dispatchEvent(new Event('change'))""")
    assert js("return $('.walkHint strong').textContent==='Patrol'")
    delay(2500)
    (root/"captures").mkdir(exist_ok=True)
    window.grab().save(str(root/"captures/walk-controls.png"))
    js("$('#dialog footer .primary').click()")
    wait_for("$('#shade').hidden && agent('primary').custom.walkStyle==='patrol'")
    assert d("snapshot")["agents"][0]["custom"]["walkStyle"] == "patrol"
    assert js("return $('#body').innerText.includes('Patrol')")
    js("customise(agent('primary'));$('#dialog footer button').click()")
    wait_for("$('#shade').hidden && agent('primary').custom.walkStyle==='auto'")
    assert js("return Exploration.walkStyle(agent('primary'),prefs)==='playful'")
    print("PASS occasional default, saved rare setting, agent preview, persisted override and reset")
finally:
    shutdown()
