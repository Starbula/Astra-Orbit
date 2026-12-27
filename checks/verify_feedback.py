"""Exercise feedback in an offscreen dashboard with a temporary test store."""
from verify_support import d, js, join, shutdown, start, sync


def log(kind, reason, target="worker", sender="primary"):
    d("log", id=sender, type=kind, details=target, text=reason)


def check():
    join("Review the first draft")
    d("register", id="worker", name="Reviewer", task="Check links", parent="primary",
      status="working", mood="curious", reason="Inspecting a broken link.")
    d("register", id="other", name="Elsewhere", task="Another run", status="working")
    log("praise", "This happened before the window opened.")
    start()
    js("""
        if (!window.Feedback) throw Error('Feedback script missing');
        if (!$('#toast').hidden) throw Error('Historical feedback replayed on load');
        window.seenFeedback=[];
        Cosmos.gesture=(...args)=>window.seenFeedback.push(args);
    """)
    initial = d("snapshot")
    worker = next(a for a in initial["agents"] if a["id"] == "worker")
    reason = "Checked <all> three links."
    log("praise", reason)
    sync()
    assert js("return seenFeedback") == [["worker", "medal", "proud"]], js("""
        return {last:state.events.at(-1), worker:agent("worker")?.board,
          available:Cosmos.canGiveFeedback("worker"), hidden:document.hidden,
          visible, notifications:prefs.notifications, toast:$('#toast').textContent}
    """)
    title = js("return $('#toast').textContent")
    assert "Coordinator" in title and "Reviewer" in title and reason in title
    assert js("return !$('#toast').querySelector('*')")
    js("$('#toast').hidden=true")
    sync()
    assert js("return seenFeedback.length") == 1

    # No pop-up should survive an overlay or a worker's request for attention.
    d("update", id="worker", attention=True, need="A choice")
    log("correction", "An older suggestion")
    sync()
    d("update", id="worker", attention=False, need="")
    log("praise", "An unrelated coordinator", sender="other")
    log("praise", "A worker cannot praise itself", sender="worker")
    log("correction", "No matching target", target="unknown")
    sync()
    assert js("return seenFeedback.length===1 && $('#toast').hidden")

    log("correction", "Please check the links in Appendix A. " * 5)
    sync()
    assert js("return seenFeedback.at(-1)") == ["worker", "wish", "thinking"]
    assert "Activity" in js("return $('#toast').textContent")
    js("$('#toast').hidden=true")
    # Feed a stale synthetic event directly to the display, never to the live host.
    js("""
        const last=state.events.at(-1);
        const next={...last,id:last.id+1,time:Date.now()/1000-30};
        Feedback.update({...state,events:[next]});
        Feedback.update({...state,events:[{...next,time:Date.now()/1000}]});
        Feedback.update({...state,events:[{...next,id:next.id+1,time:Date.now()/1000}]},true);
        if(seenFeedback.length!==2 || !$('#toast').hidden)throw Error('Skipped feedback replayed');
    """)
    after=d("snapshot")
    current=next(a for a in after["agents"] if a["id"]=="worker")
    for key in ("mood","reason","rapport","status"):
        assert current[key] == worker[key],key
    assert initial["messages"] == after["messages"] == []
    d("complete",id="worker",text="Links checked")
    log("praise","This worker has already finished.")
    sync()
    assert js("return seenFeedback.length===2 && $('#toast').hidden")
    print("PASS explicit feedback, same-run checks, safe toast, stale and busy suppression, no chat or mood changes")


if __name__ == "__main__":
    try:
        check()
    finally:
        shutdown()
