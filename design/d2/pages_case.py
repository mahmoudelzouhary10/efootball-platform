"""Result submission flow (report.html) and the dispute case in three role views."""
import json

from kit import chip, demo, icon, proto_panel, shell, st, t
from pages_2 import composer, counter, ev, msg


def anno(text):
    """Design annotation: marks a pending owner decision. Not product UI."""
    return f'<span class="anno">{icon("info","i i-s")}{text}</span>'


SEEN = f'<p class="seen">{icon("eye","i i-s")}<span>Seen by: you and the referee. Saud too, once both reports are in.</span>{anno("Evidence visibility: decision O-125")}</p>'


def sheet(step):
    head = '<span class="grab" aria-hidden="true"></span><div class="sh"><div><p class="label">Gulf Masters R16 · game 1 v Saud_GK</p><h2 id="rt" class="h2">{}</h2></div><a class="iconbtn" href="#" aria-label="Close">{}</a></div>'
    x = icon("x")
    if step == "enter":
        return head.format("Report the final score", x) + f"""<p class="small">Enter the score exactly as the game's final screen showed it. Penalties are entered separately.</p>
{counter('Rami_Fx (you)', 2, 'Your')}{counter('Saud_GK', 1, 'Opponent')}
<label class="check"><input type="checkbox"> The game went to penalties</label>
<div class="field"><span class="label">Final-score screenshot · required by this competition</span><label class="dropzone">{icon('image-plus')}<span>Add from camera or gallery</span><input type="file" class="sr" accept="image/*"></label>{SEEN}</div>
<div class="notice">{icon('eye-off')}<span>Saud can't see your score until he sends his. If the scores differ, a private case opens with the referee.</span></div>
<div style="display:flex;gap:10px"><a class="btn btn-sec" href="#">Cancel</a><a class="btn btn-pri" href="#review" style="flex:1">Review report</a></div>"""
    if step == "review":
        return head.format("Check before you send", x) + f"""<div class="roomcode" style="flex-direction:column;align-items:stretch;gap:8px"><div style="display:flex;justify-content:space-between;align-items:center"><span>Rami_Fx (you)</span><span class="score-l">2</span></div><div style="display:flex;justify-content:space-between;align-items:center"><span>Saud_GK</span><span class="score-l">1</span></div></div>
<dl class="kv"><dt>Result</dt><dd>You won 2–1</dd><dt>Penalties</dt><dd>No</dd><dt>Evidence</dt><dd>final-score.jpg (2.4 MB)</dd></dl>
<div class="notice bad">{icon('lock')}<span><b>You can't edit this after sending.</b> If it's wrong later, only a referee can correct it, and both versions are kept.</span></div>
<div style="display:flex;gap:10px"><a class="btn btn-sec" href="#enter">{icon('arrow-left')}Edit</a><a class="btn btn-pri" href="#sending" style="flex:1">{icon('send')}Send 2–1</a></div>"""
    if step == "sending":
        return head.format("Sending your report", x) + f"""<div class="upl"><div class="row"><span>{icon('check','i i-s')} Score 2–1</span><span style="color:var(--ok);font-weight:600">Sent</span></div></div>
<div class="upl"><div class="row"><span>{icon('image','i i-s')} final-score.jpg · 2.4 MB</span><span class="small">1.5 of 2.4 MB · 62%</span></div><div class="meter"><i style="width:62%"></i></div><span class="small">Slow connection. Keep this screen open; the score is already saved.</span></div>
<button class="btn btn-sec" type="button">Cancel upload (keeps the score)</button>"""
    if step == "failed":
        return head.format("Screenshot didn't upload", x) + f"""<div class="upl"><div class="row"><span>{icon('check','i i-s')} Score 2–1</span><span style="color:var(--ok);font-weight:600">Sent {t('23:04','21:04')}</span></div></div>
<div class="upl"><div class="row"><span>{icon('image','i i-s')} final-score.jpg</span><span style="color:var(--bad);font-weight:600">Failed at 64%</span></div><div class="meter bad"><i style="width:64%"></i></div><span class="small">The connection dropped. Your score is safe and on time. The screenshot is still required before {t('23:55','21:55')}.</span></div>
<div style="display:flex;gap:10px"><button class="btn btn-sec" type="button">Other file</button><button class="btn btn-pri" type="button" style="flex:1">{icon('rotate-ccw')}Retry upload</button></div>"""
    if step == "offline":
        return head.format("You're offline", x) + f"""<div class="notice" style="background:var(--warn-2)">{icon('wifi-off')}<span><b>Not sent yet.</b> Your report (2–1, one screenshot) is saved on this phone and sends when you're back online while the app is open. It counts as on time only when it arrives.</span></div>
<div style="display:flex;gap:10px"><button class="btn btn-sec" type="button">Discard</button><button class="btn btn-pri" type="button" style="flex:1">{icon('refresh-cw')}Try now</button></div>"""
    return head.format("Report sent", x) + f"""<div class="roomcode"><div><span class="small">Your report</span><br><span class="prov" style="font-size:18px">2–1 sent</span></div><div style="text-align:right"><span class="small">Saud's report</span><br>{st('waiting','Not yet')}</div></div>
<p>Saud has until {t('23:55','21:55')}. Nothing counts until both reports agree or the referee decides. If Saud doesn't report, the referee reviews; nobody wins automatically.</p>
<a class="btn btn-pri" href="#">Back to the match room</a>"""


STEPS_R = [("enter", "1 · Enter score"), ("review", "2 · Review and confirm"), ("sending", "3 · Sending (slow upload)"), ("failed", "Upload failed"), ("offline", "Offline, queued"), ("done", "4 · Sent")]


def report():
    states = {k: sheet(k) for k, _ in STEPS_R}
    body = f"""<div class="wrap page" aria-hidden="true" style="opacity:.35;pointer-events:none"><h1 class="h1">Gulf Masters R16 · game 1</h1><p class="small">Match room behind the sheet</p></div>
<div class="scrim" role="dialog" aria-modal="true" aria-labelledby="rt"><form class="sheet" id="sheet" onsubmit="return false">{sheet('enter')}</form></div>"""
    js = f"""<script>const R={json.dumps(states)};function show(){{const k=location.hash.slice(1)||'enter';if(!R[k])return;document.getElementById('sheet').innerHTML=R[k];
document.querySelectorAll('[data-proto]').forEach(a=>a.toggleAttribute('aria-current',a.dataset.proto===k));const h=document.getElementById('rt');h&&h.focus()}}addEventListener('hashchange',show);show()</script>"""
    return shell("Report result", body, "Matches", task=True, task_title="Report game 1", back="match.html#report",
                 proto=proto_panel("report flow", [("Steps and failures", STEPS_R)], "enter"), extra=js)


# ── dispute: one case, three experiences ───────────────────────────────────
def case_head(role):
    who = {"player": "You're a participant", "referee": "You're the assigned referee", "admin": "Platform administration"}[role]
    return f"""<div class="matchhead"><div class="wrap"><div class="crumb">{icon('gavel','i i-s')}Case A-121 <span class="long">· Gulf Masters R16, game 1 · Rami_Fx v Saud_GK · opened {t('23:06','21:06')}</span></div>
<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center"><h1 class="h1" style="font-size:38px">Reports differ: game 1</h1><div style="display:flex;gap:6px;flex-wrap:wrap">{st('review')}{chip('mute', who, 'user-round')}</div></div></div></div>"""


def claims(show_meta=False):
    m1 = '<span class="small">SHA-256 9f2c…a41e · original kept · EXIF: 23:01 local</span>' if show_meta else ""
    m2 = '<span class="small">SHA-256 3b70…02dd · original kept · EXIF: none</span>' if show_meta else ""
    return f"""<div class="grid g-2" style="gap:12px">
<div class="roomcode" style="flex-direction:column;align-items:flex-start;gap:6px"><span class="small">Rami_Fx reported · {t('23:04','21:04')}</span><span class="score-l">2–1</span><span class="small">{icon('image','i i-s')} 1 screenshot</span>{m1}</div>
<div class="roomcode" style="flex-direction:column;align-items:flex-start;gap:6px"><span class="small">Saud_GK reported · {t('23:05','21:05')}</span><span class="score-l">1–1</span><span class="small">{icon('image','i i-s')} 1 screenshot</span>{m2}</div></div>"""


def thread(ph):
    return f"""<section class="panel thread" aria-labelledby="cc"><div class="ph"><h2 id="cc" class="h2">Case conversation</h2><span class="ptag">{icon('lock')}2 players + referee</span></div>
<p class="privacy">{icon('lock')}Separate from the match chat. Moderators and other staff can't read it.</p>
<ol class="msgs" aria-live="polite" aria-label="Messages">{ev('bad','triangle-alert','Case opened automatically: reports differ')}
{msg('Omar.Ref','I have the case. Please both add the final-score screen and say what happened at the end.','23:08','Referee',av='OR')}
{msg('Rami_Fx','Uploaded. I scored in 90+2, the game ended 2–1.','23:10',me=(ph=="player"),av='R')}
{msg('Saud_GK','الماتش انتهى ١-١، الجول جه بعد الصافرة','23:11',av='SG')}
{ev('', 'hourglass', 'Evidence closes 22:40 tomorrow')}</ol>{composer('Write in the case')}</section>"""


def dispute_player():
    body = case_head("player") + f"""<div class="wrap room-grid"><div class="section" style="gap:20px">
<section class="actionbox" aria-labelledby="pn"><div class="statehead"><h2 id="pn">Add your evidence</h2>{chip('act', 'By 22:40 tomorrow', 'timer')}</div>
<dl class="explain"><div><dt>What happened</dt><dd>You reported 2–1 and Saud reported 1–1, so the platform opened this case. Neither score counts.</dd></div>
<div><dt>What happens next</dt><dd>Omar.Ref, who isn't connected to either of you, reviews the reports and evidence and decides with a written reason.</dd></div>
<div><dt>What you need to do</dt><dd>Add the final-score screen and a short account. Stay polite: the case is recorded.</dd></div></dl>
<label class="dropzone">{icon('image-plus')}<span>Add evidence (screenshot or recording)</span><input type="file" class="sr"></label>{SEEN}</section>
<section class="section" aria-labelledby="rp"><div class="sh2"><h2 id="rp" class="h2">The two reports</h2><span class="small">Visible now that both were sent</span></div>{claims()}</section>
<section class="section" aria-labelledby="wn"><h2 id="wn" class="h2">How this case runs</h2><ol class="steps"><li><span><b>Evidence until 22:40 tomorrow</b><br><span class="small">Late evidence is accepted only if the referee allows it.</span></span></li><li><span><b>Decision with a reason</b><br><span class="small">Confirm a score, order a replay, or another outcome allowed by this competition's rules.</span></span></li><li><span><b>One appeal each, within 24 hours</b><br><span class="small">Heard by a different referee. The decision stands meanwhile.</span></span></li></ol></section></div>
{thread('player')}</div><div class="wrap">{demo()}</div>"""
    bar = f'<div class="actionbar"><a class="btn btn-sec" href="#cc">{icon("message-circle")}Chat</a><button class="btn btn-pri" type="button">{icon("image-plus")}Add evidence</button></div>'
    return shell("Case A-121, player", body, "Matches", task=True, task_title="Case A-121", back="match.html#conflict", bar=bar)


def dispute_referee():
    body = case_head("referee") + f"""<div class="wrap room-grid"><div class="section" style="gap:20px">
<div class="notice ok">{icon('shield-check')}<span>No conflict of interest found: you aren't in either player's clan, you don't organize this competition, and you haven't ruled on these players this season.</span></div>
<section class="section" aria-labelledby="rc"><div class="sh2"><h2 id="rc" class="h2">Claims and evidence</h2><span class="small">Originals are kept; previews are re-encoded</span></div>{claims(True)}
<div class="grid g-2" style="gap:12px"><div class="video" style="aspect-ratio:16/10;background:#1b2028"><span class="frame-tag" style="position:absolute;left:10px;top:8px;font:700 11px var(--text);background:rgba(0,0,0,.55);padding:3px 8px;border-radius:4px">Rami_Fx · final screen</span></div><div class="video" style="aspect-ratio:16/10;background:#1b2028"><span style="position:absolute;left:10px;top:8px;font:700 11px var(--text);background:rgba(0,0,0,.55);padding:3px 8px;border-radius:4px">Saud_GK · final screen</span></div></div>
<p class="small">{icon('triangle-alert','i i-s')} Advisory: Saud's image has no capture metadata. This is a hint for you, never proof.</p></section>
<section class="panel" aria-labelledby="dc"><div class="ph"><h2 id="dc" class="h2">Decision</h2><span class="small">Needs a written reason and the rule applied</span></div><form class="pb section" onsubmit="return false">
<fieldset style="border:0;padding:0;margin:0;display:grid;gap:6px"><legend class="label" style="margin-bottom:6px">Outcome (options from Gulf Masters rules v2)</legend>
<label class="check"><input type="radio" name="o" checked> Confirm a score</label><label class="check"><input type="radio" name="o"> Order a replay</label><label class="check"><input type="radio" name="o"> Forfeit, based on evidence</label><label class="check"><input type="radio" name="o"> Void the game</label><label class="check"><input type="radio" name="o"> Ask for more evidence (extends the deadline)</label></fieldset>
<div class="grid g-2" style="gap:10px"><div class="field"><label for="s1">Rami_Fx</label><input id="s1" class="input" value="2" inputmode="numeric"></div><div class="field"><label for="s2">Saud_GK</label><input id="s2" class="input" value="1" inputmode="numeric"></div></div>
<div class="field"><label for="rr">Rule applied</label><select id="rr" class="input"><option>§6.1 Result evidence</option></select></div>
<div class="field"><label for="re">Reason, shown to both players</label><textarea id="re" class="input" rows="3" style="padding:12px">Both screenshots show 2–1…</textarea></div>
<button class="btn btn-pri" type="button">Review decision</button><p class="small">You'll confirm with your authenticator code. The decision is recorded in the audit log and can be appealed once.</p></form></section></div>
<div class="section" style="gap:20px">{thread('referee')}
<section class="panel" aria-labelledby="tlh"><div class="ph"><h2 id="tlh" class="h2">Timeline</h2></div><div class="pb"><ol class="tl">
<li><time>22:46</time><span class="ic act">{icon('play')}</span><span>Both joined the room</span></li><li><time>23:04</time><span class="ic">{icon('clipboard-pen')}</span><span>Rami_Fx reported 2–1</span></li><li><time>23:05</time><span class="ic">{icon('clipboard-pen')}</span><span>Saud_GK reported 1–1</span></li><li><time>23:06</time><span class="ic bad">{icon('triangle-alert')}</span><span>Case opened automatically</span></li><li><time>23:08</time><span class="ic gold">{icon('gavel')}</span><span>Assigned to you by the dispute queue</span></li></ol></div></section></div></div><div class="wrap">{demo()}</div>"""
    bar = f'<div class="actionbar"><a class="btn btn-sec" href="#cc">{icon("message-circle")}Chat</a><button class="btn btn-pri" type="button">{icon("gavel")}Decide</button></div>'
    return shell("Case A-121, referee", body, None, task=True, task_title="Case A-121 · referee", back="admin.html", bar=bar)


def dispute_admin():
    log = [("23:06","System","Case opened (reports differ)"),("23:08","Dispute queue","Assigned to Omar.Ref"),("23:09","Omar.Ref","Viewed evidence: Saud_GK screen"),("23:10","Omar.Ref","Viewed evidence: Rami_Fx screen"),("23:21","Lina.N (admin)","Opened evidence with reason: \"Quality check of case handling\"")]
    tr = "".join(f'<tr><td class="num">{a}</td><td>{b}</td><td>{c}</td></tr>' for a, b, c in log)
    body = case_head("admin") + f"""<div class="wrap page"><div class="grid g-main" style="align-items:start"><div class="section" style="gap:24px">
<section class="section" aria-labelledby="ov"><h2 id="ov" class="h2">Case oversight</h2><dl class="kv" style="background:var(--s1);padding:16px 18px;border-radius:14px"><dt>Referee</dt><dd>Omar.Ref · 3 open cases · median decision 41 min</dd><dt>Deadline</dt><dd>Evidence closes 22:40 tomorrow · decision due 23:40</dd><dt>Priority</dt><dd>High: knockout, game 2 waits on it</dd><dt>Appeals</dt><dd>Would go to the dispute team (not Omar.Ref)</dd></dl>
<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-sec" type="button">{icon('repeat')}Reassign</button><button class="btn btn-sec" type="button">{icon('arrow-up-right')}Escalate to dispute team</button><button class="btn btn-sec" type="button">{icon('timer-reset')}Extend deadline</button></div>
<p class="small">Admins manage the case; they don't decide it unless they take it as a referee, and the conflict check applies to them too.</p></section>
<section class="section" aria-labelledby="ev"><div class="sh2"><h2 id="ev" class="h2">Evidence access</h2><span class="small">Every view is logged</span></div>
<div class="notice">{icon('lock-keyhole')}<span>Evidence is hidden from administrators by default. Opening it needs a written reason and your authenticator code, and both players' view of the case shows that an administrator looked.</span>{anno('Admin access rule: part of O-125')}</div>
<button class="btn btn-sec" type="button" style="align-self:flex-start">{icon('eye')}Open evidence with a reason</button></section>
<section class="panel" aria-labelledby="al"><div class="ph"><h2 id="al" class="h2">Access and audit log</h2><a href="#">Verify chain</a></div><div style="overflow-x:auto"><table class="t"><thead><tr><th>Time</th><th>Who</th><th>What</th></tr></thead><tbody>{tr}</tbody></table></div></section></div>
<aside class="section" style="gap:20px"><section class="panel" aria-labelledby="ret"><div class="ph"><h2 id="ret" class="h2">Retention</h2></div><div class="pb section"><p class="small">Match evidence and this case's messages are kept until the competition is archived, plus the appeal window, plus 90 days (O-23). Longer only while a case or fraud review is open.</p><p class="small">Identity-verification evidence is a different store with its own reviewers. It never appears in match cases.</p></div></section>
<section class="panel" aria-labelledby="pc"><div class="ph"><h2 id="pc" class="h2">Players</h2></div><ul class="list"><li><span class="avatar">R</span><span class="grow"><b>Rami_Fx</b><br><span class="small">0 cases this season</span></span></li><li><span class="avatar">S</span><span class="grow"><b>Saud_GK</b><br><span class="small">1 earlier case (upheld for Saud)</span></span></li></ul></section></aside></div>{demo()}</div>"""
    return shell("Case A-121, admin", body, None)
