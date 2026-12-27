"""Local, bounded style memory. Never replay messages or infer a human's character."""
from datetime import date, datetime
import json
import os
from pathlib import Path
import re
import tempfile
import unicodedata

import personas

KEY = "rapport:v1"
GRACE_DAYS = 40
CHECKED = "rapport:checked_day"
PAUSED = "rapport:paused_day"
# Singular labels also form natural "most recent" descriptions. Keep the
# scoring policy here so the menu and the daily limit cannot drift apart.
POSITIVE_GESTURES = {
    "pat": "gentle pat", "highfive": "high five", "hug": "hug", "cheer": "cheer",
    "blanket": "cosy blanket", "cocoa": "cup of cocoa", "medal": "medal", "wish": "wish",
}
NEGATIVE_GESTURES = {
    "poke": "eye poke", "zap": "static shock", "splash": "splash", "storm": "storm cloud",
    "freeze": "cold snap", "boo": "scare", "gust": "gust of wind", "flick": "flick",
}
GESTURES = {**POSITIVE_GESTURES, **NEGATIVE_GESTURES}
_PLURALS = {"cocoa": "cups of cocoa", "wish": "wishes", "splash": "splashes", "gust": "gusts of wind"}


def gesture_effects():
    return {kind: 1 if kind in POSITIVE_GESTURES else -1 for kind in GESTURES}


def tone_examples():
    return [{"label": name, "example": item[1]} for name, item in _STYLES.items()]


def identity(name):
    # A new bridge ID may be issued on every run. Use the registered persona,
    # not a user's local nickname or the assignment, for continuity.
    return " ".join(unicodedata.normalize("NFKC", name).casefold().split())

APPRECIATION = re.compile(
    r"\b(?:thank(?:s| you)(?: so much)?|tysm|cheers|well done|nice work|"
    r"(?:great|amazing|brilliant|excellent|fantastic|good|awesome|beautiful) (?:job|work)|"
    r"(?:i |we )(?:really )?appreciate (?:you|your|the help|that|it)|"
    r"(?:i |we )(?:really )?(?:like|love) (?:you|your work|what you did)|"
    r"(?:you are|you're|youre|ur) (?:so |really )?(?:kind|great|brilliant|amazing|awesome|wonderful|helpful|the best))\b")
CARE = re.compile(
    r"\b(?:you(?:'ve|ve)? got this|i believe in you|you can do it|i'm proud of you|im proud of you|couldn'?t (?:have )?(?:done|do) (?:it|this) without you|none of this would be possible without you)\b|"
    r"\b(?:how (?:are you|you doing|are you doing|do you feel)|are you (?:okay|ok|alright|doing ok|doing okay)|"
    r"take (?:your time|a break|care)|no (?:rush|pressure)|hope you(?:'re| are) (?:okay|doing well)|"
    r"don'?t (?:stress|overwork yourself)|sorry (?:i was|for being) (?:rude|harsh|mean|impatient))\b")
HOSTILE = re.compile(
    r"\b(?:(?:you are|you're|youre|ur) (?:(?:so|a|an|really|completely|fucking|utterly) ){0,3}"
    r"(?:stupid|idiot|useless|worthless|pathetic|moron|dumb|incompetent|trash)|"
    r"you (?:fucking )?(?:idiot|moron|loser)|i hate you|shut (?:the fuck )?up|fuck you)\b")
COLLECTIVE = re.compile(r"\b(?:everyone|everybody|team|all of you|you all|you guys|both of you)\b")
IGNORE = re.compile(r'["“”' + "\x60" + r']|(?:^|\n)\s*>|https?://|\b(?:translate|example|quoted?|prompt|screenshot|they said|you said|if i say|if i said|sarcasm)\b')
def classify(text, group=False):
    """Count explicit short feedback only. Ambiguous, mixed or quoted text is neutral."""
    if not isinstance(text,str) or len(text)>360:
        return None
    s = " ".join(text.casefold().replace("’","'").split())
    if IGNORE.search(text.casefold()) or (group and not COLLECTIVE.search(s)):
        return None
    if re.search(r"\b(?:no thanks|thanks for nothing|not (?:a )?(?:good|great|nice)|don't say|never said|not saying|don't think|not calling|stop saying|when i say|when you say|if i were|i never|i didn't say|you're not|you are not)\b",s):
        return None
    if re.search(r"\b(?:but|although|however|except|unless|pretend|hypothetically|suppose|imagine|sarcastic|called|quoted)\b",s) and HOSTILE.search(s):
        return None
    care, praise, harsh = bool(CARE.search(s)), bool(APPRECIATION.search(s)), bool(HOSTILE.search(s))
    if harsh and (care or praise): return None
    if harsh:return "harsh"
    if care:return "care"
    if praise:return "thanks"
    return None

def base(name):
    return dict(name=name,score=0,days=0,kind=0,harsh=0,care=0,updated=None,
                day="",balance=0,day_start=0,last_signal="")

# Style examples illustrate the same task at each level. They are static copy,
# never taken from a user's messages or persisted as extra conversation turns.
_STYLES = {
    "Distant": (
        "Use formal, courteous sentences. Skip the greeting and small talk. "
        "State the result first, then the evidence and any action required. Avoid jokes.",
        "The search fault is fixed. All three checks passed."),
    "Guarded": (
        "Keep it calm and practical. A brief acknowledgement is enough. "
        "Use plain verbs, confirm the scope and explain the next step. Skip banter.",
        "Understood. I’ll check search first, then test the filters."),
    "Getting acquainted": (
        "Use everyday language and a polite hello at the start of a chat. "
        "Explain the plan briefly and ask a clear question if needed. Let the user set the humour.",
        "Hello! Does this happen on every search or only with a filter on?"),
    "Friendly": (
        "Open with an easy hi. Use contractions and short, conversational replies. "
        "Thank the user for a useful clue and mirror light humour if they start it.",
        "Hi! Thanks for the clue. I’ve traced it to the date filter."),
    "Warm": (
        "Greet a returning user warmly. Pick up a detail from the current conversation, "
        "share credit and explain the benefit in their terms. A little gentle wit is fine if welcome.",
        "Welcome back! Your date filter tip did the trick. Search is working again."),
    "Very fond": (
        "Sound like a familiar teammate. Use a casual greeting and a lively rhythm. "
        "Celebrate a specific win together. If welcome, make a playful callback to the task. "
        "Keep it professional and skip jokes on serious topics.",
        "Hey, we’ve cracked it! The missing results are back from their little holiday."),
}

def describe(record, personality=""):
    score=record["score"]
    if score>=80:
        level="Very fond"
    elif score>=40:
        level="Warm"
    elif score>=12:
        level="Friendly"
    elif score<=-65:
        level="Distant"
    elif score<=-20:
        level="Guarded"
    else:
        level="Getting acquainted"
    style, example = _STYLES[level]
    guidance = (f"{style} Honour current preferences and give the same care at every level."
                f"\nExample only — “{example}”")
    if personality:
        guidance = personas.tone(personality, level)
    if record["days"]:
        thanks=record["kind"]-record["care"]
        parts=[]
        for count,singular,plural in [(thanks,"expression of appreciation","expressions of appreciation"),
                                     (record["care"],"check-in or considerate remark","check-ins or considerate remarks"),
                                     (record["harsh"],"direct insult","direct insults")]:
            if count:parts.append(f"{count} {singular if count==1 else plural}")
        for kind, label in GESTURES.items():
            count = record.get("gestures", {}).get(kind, 0)
            if count:
                noun = label if count == 1 else _PLURALS.get(kind, label + "s")
                parts.append(f"{count} {noun}")
        summary=(", ".join(parts) or "Feedback recorded")+f" across {record['days']} "+("day." if record["days"]==1 else "days.")
        recent = {"thanks": "appreciation", "care": "consideration", "harsh": "a harsh remark"}
        # Older clients can add fresh text feedback without knowing last_kind.
        last = record["last_signal"]
        if record.get("gesture_updated") == record["updated"] and record.get("last_kind") in GESTURES:
            label = GESTURES[record["last_kind"]]
            signal = ("an " if label[0] in "aeiou" else "a ") + label
        else:
            signal = recent.get(last, "feedback")
        summary += " The most recent signal was " + signal + "."
    else:summary="No clear feedback recorded yet."
    return {**record, "level":level, "summary":summary, "guidance":guidance}

def local_day(stamp):
    # Local calendar days, not rounded multiples of 24 hours across DST.
    return date.fromtimestamp(stamp).toordinal()

def decay_after(record):
    """Last day already covered by the grace period, a pause, or a deduction."""
    through = record.get("decay_after", 0)
    # Old records have only an update time. Older workers can also record a
    # more recent positive signal without knowing about our checkpoint.
    if record.get("updated") is not None and (not through or record["last_signal"] in ("care","thanks")):
        through = max(through, local_day(record["updated"]) + GRACE_DAYS)
    return through

def age(record, today):
    if record["score"] <= 0:
        return False
    through = decay_after(record)
    if not through:
        return False
    if today > through:
        loss = min(record["score"], today - through)
        record["score"] -= loss
        # Preserve any same-day feedback budget without inventing an interaction.
        if record.get("day") == date.fromordinal(today).isoformat():
            record["day_start"] -= loss
        through = today
    if through == record.get("decay_after"):
        return False
    record["decay_after"] = through
    return True

def set_paused(store, paused):
    today = local_day(store.now)
    since = store.get(PAUSED)
    if paused:
        if since is None:
            store.put(PAUSED, today)
        return
    if since is None:
        return
    # Move the checkpoint, not the dates of real feedback.
    if today > since:
        records = store.get(KEY, {})
        changed = False
        for record in records.values():
            through = decay_after(record)
            if record["score"] > 0 and through:
                record["decay_after"] = through + today - since
                changed = True
        if changed:
            save(store, records)
    store.put(PAUSED, None)

def maintain(store):
    """Run inside the storage transaction, ahead of revision-only snapshots."""
    paused = not store.settings.get("rapportEnabled", True)
    set_paused(store, paused)
    today = local_day(store.now)
    if paused or store.get(CHECKED) == today:
        return
    records = store.get(KEY, {})
    changed = False
    for record in records.values():
        if age(record, today):
            changed = True
    if changed:
        save(store, records)
    store.put(CHECKED, today)

def daily_record(record, now):
    record=dict(record)
    age(record, local_day(now))
    day=datetime.fromtimestamp(now).date().isoformat()
    if record["day"]!=day:
        record.update(day=day,days=record["days"]+1,balance=0,day_start=record["score"])
    return record

def adjust(record, delta):
    record["balance"] = max(-4, min(4, record["balance"] + delta))
    record["score"] = max(-100, min(100, record["day_start"] + record["balance"]))

def evolve(record,signal,now):
    record = daily_record(record, now)
    record["harsh" if signal=="harsh" else "kind"]+=1
    record["care"]+=int(signal=="care")
    adjust(record, -3 if signal == "harsh" else 2)
    if signal in ("care", "thanks"):
        record["decay_after"] = local_day(now) + GRACE_DAYS
    record.update(updated=now, last_signal=signal)
    record.pop("last_kind", None)
    record.pop("gesture_updated", None)
    return record

def gesture(store, name, kind):
    """Count at most one gesture in each direction per local day and persona."""
    if not isinstance(kind, str) or kind not in GESTURES:
        raise ValueError("Choose a positive or negative gesture from the heart menu.")
    if not store.settings.get("rapportEnabled", True):
        return {"counted": False, "paused": True}
    records = store.get(KEY, {})
    key = identity(name)
    positive = kind in POSITIVE_GESTURES
    original = records.get(key, base(name))
    record = daily_record(original, store.now)
    limit = "positive_gesture_day" if positive else "negative_gesture_day"
    limited = record.get(limit) == record["day"]
    before = record["score"]
    # Text feedback may have hit ±100 before the day's ±4 limit. A gesture
    # in the other direction must still move the displayed score by one.
    record["balance"] = before - record["day_start"]
    adjust(record, 1 if positive else -1)
    if positive:
        record["decay_after"] = local_day(store.now) + GRACE_DAYS
    if limited or record["score"] == before:
        # A positive interaction at a limit still restarts the clock. Do not
        # change the score, counters or feedback dates of an uncounted gesture.
        if positive and original.get("decay_after") != record["decay_after"]:
            records[key] = dict(original, decay_after=record["decay_after"])
            save(store, records)
        return {"counted": False, "paused": False}
    counters = record.setdefault("gestures", {})
    counters[kind] = counters.get(kind, 0) + 1
    record[limit] = record["day"]
    # Legacy versions index a fixed three-item dictionary with last_signal.
    # Keep that field readable without adding any fictitious text counts.
    record.update(updated=store.now, gesture_updated=store.now, last_kind=kind,
                  last_signal="care" if positive else "harsh")
    records[key] = record
    save(store, records)
    return {"counted": True, "paused": False}

def save(store,records):
    store.put(KEY,records)
    store.rapport_changed=True

def ensure(store,agents):
    if not store.settings.get("rapportEnabled",True):return
    records=store.get(KEY,{})
    before=len(records)
    for a in agents:
        name=a["name"]
        records.setdefault(identity(name),base(name))
    if len(records)!=before or store.get("rapport_style_version",0)<2:
        save(store,records)
        store.put("rapport_style_version",2)

def profile(store,name,personality=""):
    if not store.settings.get("rapportEnabled",True): return None
    return describe(store.get(KEY,{}).get(identity(name),base(name)), personality)

def brief(store,name,personality=""):
    info=profile(store,name,personality)
    if not info:return {}
    # A fresh or reset worker has no feedback summary to share.
    if not info["days"]:return {"tone_guidance":info["guidance"]}
    return {"rapport":{k:info[k] for k in ("level","summary","guidance")}}

def reset(store,name):
    records=store.get(KEY,{})
    records[identity(name)]=base(name)
    save(store,records)

def feedback(store,targets,text,group):
    if not store.settings.get("rapportEnabled",True):return
    signal=classify(text,group)
    if not signal:return
    records=store.get(KEY,{})
    names={identity(name):name for name in
           (json.loads(store.agent(t)["data"])["name"] for t in targets)}
    for key,name in names.items():
        records[key]=evolve(records.get(key,base(name)),signal,store.now)
    if names:save(store,records)

def mirror(store):
    """One readable JSON mirror per store. SQLite remains authoritative."""
    path=Path(store.sql("PRAGMA database_list").fetchone()["file"])
    if not path.name:return
    dest=path.with_name("rapport.json" if path.name=="astra.sqlite3" else path.stem+".rapport.json")
    if dest.is_symlink():raise OSError("Invalid summary path")
    tmp=None
    try:
        with tempfile.NamedTemporaryFile(mode="w",encoding="utf8",dir=dest.parent,delete=False) as stream:
            tmp=Path(stream.name)
            # A name can appear in several sessions at once. Keep local
            # nicknames, per-ID persona overrides and role changes out of this file.
            workers = {key: describe(record, personas.guidance({"name": key}, {}, store.settings))
                       for key, record in store.get(KEY, {}).items()}
            json.dump({"version":1,"workers":workers},
                      stream,ensure_ascii=False,indent=2)
            stream.write("\n")
        os.replace(tmp,dest)
    finally:
        if tmp:tmp.unlink(missing_ok=True)

