/* Build once per storage snapshot. History keeps all runs, but chat, search,
   badges and receipts must agree on which messages belong to the current run. */
window.Conversations = (() => {
  'use strict';
  const USER = '@user';
  const empty = Object.freeze([]);
  const cache = new WeakMap();

  function direct(message) {
    if (message.group || message.targets.length !== 1) return '';
    const target = message.targets[0];
    if (message.sender === USER) return target;
    return target === USER ? message.sender : '';
  }

  function shared(message) {
    return !!message.group || (
      message.sender !== USER && message.targets.some(id => id !== USER)
    );
  }

  // A direct bridge reply carries a delivery link even for "thanks".
  // Hide only redundant quotes. The link remains available for history,
  // search and receipts, including when the parent is outside the viewport.
  function showQuote(m, parent, previous) {
    if (!parent) return false;
    if (m.sender === USER || shared(m) || !direct(m) || previous?.id !== parent.id) return true;
    if (m.choice || parent.action || parent.choices?.length || parent.attachments?.length) return true;
    const body = (parent.text || '').trim();
    return /[?？]/.test(body) ||
      /^(?:(?:hey|hi|please)[,\s]+)?(?:who|what|when|where|why|how|which|whose|can|could|will|would|do|does|did|are|is|am|was|were|have|has|should|shall|may)\b/i.test(body);
  }

  function append(map, key, value) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(value);
  }

  function searchText(m) {
    return [m.text, m.action, m.choice, ...(m.attachments || []).map(f => f.name)]
      .join(' ').toLocaleLowerCase();
  }

  function build(snapshot) {
    const workers = new Map(snapshot.agents.map(a => [a.id, a]));
    const currentBoards = new Set(snapshot.agents.filter(a => !ended(a)).map(a => a.board));
    const hasBoards = !!snapshot.boards?.length;
    const live = new Set((snapshot.boards || [])
      .filter(b => b.ended == null && currentBoards.has(b.id))
      .map(b => b.id).sort());
    const history = new Map();
    const byId = new Map();
    const replies = new Map();
    const latest = new Map();
    const groups = [];
    const directUnread = new Map();
    const groupUnread = new Map();
    const unreadIds = new Map();
    const incoming = [];

    function run(id) {
      if (!history.has(id)) {
        history.set(id, {shared: [], privateChats: new Map(), people: new Set(), updates: []});
      }
      return history.get(id);
    }
    for (const update of snapshot.bubbleHistory || []) {
      if (update.board) run(update.board).updates.push(update);
    }
    for (const m of snapshot.messages) {
      byId.set(m.id, m);
      if (m.reply != null) append(replies, m.reply, m);
      const board = run(m.board);
      const addressed = m.targets.includes(USER);
      const unread = addressed && m.sender !== USER && !m.acked?.includes(USER);
      const worker = direct(m);
      if (worker) {
        append(board.privateChats, worker, m);
        if (hasBoards && workers.get(worker)?.board !== m.board) continue;
        latest.set(worker, m);
        if (unread) {
          incoming.push(m);
          append(unreadIds, worker, m.id);
          directUnread.set(worker, (directUnread.get(worker) || 0) + 1);
        }
      } else if (shared(m)) {
        board.shared.push(m);
        if (m.sender !== USER) board.people.add(m.sender);
        for (const id of m.targets) if (id !== USER) board.people.add(id);
        if (!m.group || (!addressed && m.sender !== USER)) continue;
        if (hasBoards && !live.has(m.board)) continue;
        // A peer reply can CC the user for board visibility. It belongs to
        // the worker thread, not the user's group chat. A new group message,
        // or an answer to the user's group question, still reaches the swarm.
        const parent = byId.get(m.reply);
        if (m.sender !== USER && parent && parent.sender !== USER && parent.sender !== m.sender) continue;
        groups.push(m);
        if (unread) {
          incoming.push(m);
          append(unreadIds, null, m.id);
          if (!hasBoards || workers.get(m.sender)?.board === m.board) {
            groupUnread.set(m.sender, (groupUnread.get(m.sender) || 0) + 1);
          }
        }
      }
    }

    function messagesFor(agent) {
      if (!agent) return groups;
      return history.get(agent.board)?.privateChats.get(agent.id) || empty;
    }
    function search(query) {
      const hits = new Map();
      if (query) {
        for (const agent of workers.values()) {
          const hit = messagesFor(agent).findLast(m => searchText(m).includes(query));
          if (hit) hits.set(agent.id, hit);
        }
      }
      return hits;
    }
    function sameChannel(m, other) {
      return shared(m) ? shared(other) : !!direct(m) && direct(m) === direct(other);
    }
    function parentOf(m) {
      const parent = byId.get(m.reply);
      return parent && sameChannel(m, parent) ? parent : null;
    }
    function answersTo(m) {
      return (replies.get(m.id) || empty).filter(reply =>
        reply.board === m.board && sameChannel(m, reply) && m.targets.includes(reply.sender)
      );
    }
    return {
      run, latest, search, messagesFor, parentOf, answersTo, incoming,
      scope: agent => !hasBoards ? null : agent ? [agent.board] : Array.from(live),
      unreadIds: agent => unreadIds.get(agent?.id ?? null) || empty,
      unread: id => directUnread.get(id) || 0,
      newGroup: id => groupUnread.get(id) || 0
    };
  }

  function forSnapshot(snapshot) {
    if (snapshot.conversations) return snapshot.conversations;
    // Preview objects are edited in place. Real snapshots are replaced atomically.
    if (snapshot.session === 'preview') return build(snapshot);
    if (!cache.has(snapshot)) cache.set(snapshot, build(snapshot));
    return cache.get(snapshot);
  }
  return {forSnapshot, direct, shared, showQuote};
})();
