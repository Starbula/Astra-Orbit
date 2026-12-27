/* Serialise refreshes. A change made during a pending snapshot needs one
   more read after that snapshot, even when several controls update together. */
let inFlight = null;
let queuedRefresh = null;

function refresh(force = false) {
  if (!force && !visible) return Promise.resolve();
  if (inFlight) {
    if (!force) return inFlight;
    if (!queuedRefresh) {
      queuedRefresh = inFlight.then(() => {
        queuedRefresh = null;
        return refresh(true);
      });
    }
    return queuedRefresh;
  }
  inFlight = readSnapshot(force).finally(() => { inFlight = null; });
  return inFlight;
}

function notifyIncoming(next) {
  const last = raw.messages.at(-1)?.id ?? 0;
  const incoming = Conversations.forSnapshot(next).incoming.filter(m => m.id > last);
  if (!incoming.length) return;
  const muted = new Set(next.agents.filter(a => a.custom?.notify === false).map(a => a.id));
  if (prefs.notifications && incoming.some(m => !muted.has(m.sender))) {
    host.control('attention');
    if (prefs.sound) host.control('beep');
  }
  for (const message of incoming) Cosmos.react(message.sender);
}

function resetSession(next) {
  Chat.stopVoice();
  call('watching', {session: next.session});
  selected = null;
  tab = 'chat';
  $('#past').hidden = !next.agents.length || next.agents.some(a => !ended(a));
  $('#find').value = '';
  $('#feed').hidden = true;
  Cosmos.reset();
}

async function readSnapshot(force) {
  let next;
  try {
    next = await call('snapshot', force ? {force:true} : {revision:raw?.revision});
  } catch (error) {
    offline = true;
    $('#connection').textContent = 'Bridge unavailable';
    if (force) toast(error.message);
    return;
  }

  const reconnected = offline;
  offline = false;
  if (!next || next.unchanged) {
    if (reconnected && raw) render();
    return;
  }
  const switched = raw?.session !== next.session;
  if (!preview && !switched) notifyIncoming(next);
  raw = next;
  if (preview) return;
  if (switched) resetSession(next);
  else if (next.agents.length && next.agents.every(ended) && state?.agents.some(a => !ended(a))) {
    $('#past').hidden = false;
  }
  prefs = displayPrefs(raw.settings);
  render();
  window.Feedback?.update(state, switched || reconnected);
}
