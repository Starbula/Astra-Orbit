/* Public feedback for one participant. Keep the disclosure open across live refreshes. */
window.Rapport = (() => {
  'use strict';
  let current = null;
  const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
  const copy = s => typeof s === 'string' ? s.trim() : '';
  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function action(label, className) {
    const btn = element('button', className, label);
    btn.type = 'button';
    return btn;
  }
  function mount(container, a) {
    if (!container || !a) return;
    const r = a.rapport || {};
    const who = copy(a.name) || copy(r.name) || 'this worker';
    const registered = copy(r.name) || who;
    const sessionId = typeof state === 'object' && state ? state.session : null;
    const demo = typeof preview !== 'undefined' && preview;
    const key = JSON.stringify([demo,sessionId,a.id]);
    const revision = JSON.stringify([r.updated,r.score,r.days,r.kind,r.harsh]);
    if (current?.key !== key) current = {key, open:false};
    const ui = current;
    if (ui.revision !== revision && !ui.pending) {
      ui.confirm = false;
      ui.notice = '';
    }
    ui.revision = revision;
    const panel = element('details','rapport');
    panel.open = ui.open;
    panel.addEventListener('toggle', () => {
      if (ui.panel !== panel) return;
      ui.open = panel.open;
      if (!ui.open && !ui.pending) {
        ui.confirm = false;
        ui.notice = '';
        ui.paint();
      }
    });
    ui.panel = panel;
    const summary = element('summary','rp-summary');
    const label = element('span','rp-label');
    const title = 'Rapport with ' + who;
    const titleNode = element('span','rp-title',title);
    titleNode.title = title;
    const level = copy(r.level) || 'No feedback yet';
    label.append(titleNode,element('strong','rp-level', level));
    const icon = element('span','rp-orbits');
    icon.setAttribute('aria-hidden','true');
    summary.append(icon, label);
    panel.append(summary);
    const content = element('div','rp-content');
    content.append(element('p','rp-caption','Simulated rapport affects tone only. It follows the registered name “'+registered+'” across sessions.'));
    if (Number.isFinite(r.score)) {
      const score = Math.max(-100,Math.min(100,r.score));
      const signed = (score > 0 ? '+' : '') + score;
      const track = element('div','rp-scale');
      track.setAttribute('role','meter');
      track.setAttribute('aria-label','Simulated rapport score');
      track.setAttribute('aria-valuemin','-100');
      track.setAttribute('aria-valuemax','100');
      track.setAttribute('aria-valuenow',String(score));
      track.setAttribute('aria-valuetext',level+', '+signed+' on a scale from minus 100 to plus 100');
      track.title = 'Rapport score '+signed+' on a scale from −100 to +100';
      track.style.setProperty('--rp-position',((100+score)/2)+'%');
      const legend = element('div','rp-legend');
      legend.setAttribute('aria-hidden','true');
      legend.append(element('span','','Reserved'),element('strong','',signed),element('span','','Warm'));
      content.append(track,legend);
    }
    const days = count(r.days), kind = count(r.kind), harsh = count(r.harsh);
    const facts = [];
    if (days !== null) facts.push(days+' '+(days===1?'day':'days')+' of feedback');
    if (kind !== null) facts.push(kind+' kind');
    if (harsh !== null) facts.push(harsh+' harsh');
    const fallback = days && facts.length ? facts.join('  ·  ') : a.rapport ?
      'No clear feedback has been recorded yet.' : 'No rapport record is available here.';
    content.append(element('p','rp-summary-text',copy(r.summary) || fallback));
    if (copy(r.guidance)) {
      const guidance = element('p','rp-guidance');
      guidance.append(element('strong','','Tone guidance for '+who),copy(r.guidance));
      content.append(guidance);
    }
    const footer = element('div','rp-footer');
    const date = Number.isFinite(r.updated) && r.updated>0 ? new Date(r.updated*1000) : null;
    if (date && Number.isFinite(date.getTime())) {
      const time = element('time','rp-updated','Updated '+date.toLocaleDateString('en-GB',
        {day:'numeric',month:'short',year:'numeric'}));
      time.dateTime = date.toISOString();
      time.title = date.toLocaleString('en-GB');
      footer.append(time);
    }
    const reset = action('Reset','smallBtn rp-reset');
    reset.setAttribute('aria-label','Reset rapport with '+who);
    const confirm = element('div','rp-confirm');
    confirm.setAttribute('role','group');
    confirm.setAttribute('aria-label','Confirm rapport reset for '+who);
    const cancel = action('Cancel','smallBtn');
    const apply = action('Reset rapport','smallBtn rp-apply');
    confirm.append(element('p','','Reset rapport for “'+registered+'” across all sessions? This cannot be undone.'),cancel,apply);
    const notice = element('p','rp-notice');
    notice.setAttribute('role','status');
    footer.append(reset);
    content.append(footer,confirm,notice);
    panel.append(content);
    ui.paint = () => {
      confirm.hidden = !ui.confirm;
      reset.hidden = !!ui.confirm;
      reset.disabled = demo || !a.rapport || !!ui.pending;
      apply.disabled = cancel.disabled = demo || !!ui.pending;
      notice.textContent = ui.pending ? 'Resetting rapport…' : ui.notice || '';
    };
    const focus = btn => btn.focus({preventScroll:true});
    reset.onclick = () => {
      ui.confirm = true;
      ui.notice = '';
      ui.paint();
      focus(cancel);
      confirm.scrollIntoView({block:'nearest'});
    };
    cancel.onclick = () => {
      ui.confirm = false;
      ui.paint();
      focus(reset);
    };
    panel.onkeydown = e => {
      if (e.key === 'Escape' && ui.confirm) {
        e.preventDefault();
        e.stopPropagation();
        if (!ui.pending) cancel.click();
      }
    };
    apply.onclick = async () => {
      if (demo || !ui.confirm || ui.pending || ui.panel !== panel || current !== ui) return;
      ui.pending = true;
      ui.paint();
      try {
        await change('reset_rapport',{id:a.id});
        ui.notice = 'Rapport reset for '+who+'.';
      } catch (error) {
        ui.notice = error?.message || 'Could not reset rapport. Please try again.';
      } finally {
        ui.pending = ui.confirm = false;
        ui.paint();
        if (ui.panel.isConnected && ui.panel.open) focus(ui.panel.querySelector('.rp-reset'));
      }
    };
    ui.paint();
    container.append(panel);
    return panel;
  }
  return {mount};
})();
