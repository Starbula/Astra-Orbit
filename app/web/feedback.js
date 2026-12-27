/* Deliberately addressed feedback is transient. Never edit a worker report. */
window.Feedback = (() => {
  'use strict';
  let sessionId = null;
  let newest = 0;

  function available(agent, now) {
    return agent && (agent.status === 'working' || agent.status === 'idle') &&
      !agent.attention && !(agent.typing_until > now) && agent.custom?.notify !== false;
  }

  function update(snapshot, reset = false) {
    const events = snapshot.events;
    const switched = sessionId !== snapshot.session;
    const from = newest;
    sessionId = snapshot.session;
    const high = events.at(-1)?.id || 0;
    // Consume skipped events too. A later render should never replay them.
    newest = switched ? high : Math.max(newest, high);
    if (switched || reset || high <= from || !visible || preview || offline ||
        document.hidden || !prefs.notifications || session()?.archived) return;
    if (document.querySelector('#toast:not([hidden]),#board:not([hidden]),#feed:not([hidden]),' +
        '#shade:not([hidden]),#popup:not([hidden]),#gestures:not([hidden])')) return;

    const now = Date.now() / 1000;
    for (let i = events.length - 1; i >= 0 && events[i].id > from; i--) {
      const e = events[i];
      if (e.type !== 'praise' && e.type !== 'correction') continue;
      if (e.source !== 'agent' || e.session !== snapshot.session ||
          !Number.isFinite(e.time) || e.time > now || now - e.time > 12) continue;
      const lead = snapshot.byAgent.get(e.agent);
      const worker = snapshot.byAgent.get(e.details);
      if (!available(lead, now) || !available(worker, now) ||
          worker === lead || worker.parent !== lead.id || worker.board !== lead.board) continue;
      const board = snapshot.boards.find(b => b.id === lead.board);
      if (!board || board.root !== lead.id || board.ended != null ||
          e.time < Math.max(lead.started, worker.started, board.started)) continue;
      // Timestamps can tie on Windows. A later join or move invalidates the old target.
      if (events.slice(i + 1).some(later =>
        (later.agent === worker.id || later.agent === lead.id) &&
        ['registered','reconnected','parent','assignment'].includes(later.type))) continue;
      if (Cosmos.canGiveFeedback && !Cosmos.canGiveFeedback(worker.id)) continue;
      const reason = e.text.trim().replace(/\s+/g, ' ');
      if (!reason) continue;
      const praise = e.type === 'praise';
      const label = praise ? ' praised ' : ' suggested a correction for ';
      const name = a => a.name.length > 24 ? a.name.slice(0, 23) + '…' : a.name;
      const detail = reason.length <= 95 ? reason : 'See Activity for the full reason.';
      if (prefs.expressions && !prefs.reduced && prefs.intensity > 0) {
        Cosmos.gesture(worker.id, praise ? 'medal' : 'wish', praise ? 'proud' : 'thinking');
      }
      // toast writes textContent, so worker-supplied names and reasons stay literal.
      toast(name(lead) + label + name(worker) + ' · ' + detail);
      return;
    }
  }

  return {update};
})();
