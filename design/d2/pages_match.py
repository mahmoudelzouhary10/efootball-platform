"""Individual match room as an interactive prototype of the whole lifecycle (match.html)."""
import json

from kit import chip, crest, demo, icon, proto_panel, shell, st, t, tz
from pages_2 import composer, ev, msg

RULE = '<a class="rulelink" href="#rules">Gulf Masters rules v2</a>'

# Each state: chip, title, step (0-5), happened, next, you, actions [(kind, icon, label)], bar, extra (html key)
S = {
 "scheduled": dict(chip="scheduled", title="Match scheduled", step=0,
   happened=f"The organizer scheduled game 1 for Thu {t('23:00','21:00')}.",
   next=f"Check-in opens at {t('22:30','20:30')} and closes at {t('22:55','20:55')}.",
   you="Nothing yet. If you can't make it, propose another time now; the current time stands until Saud accepts.",
   actions=[("sec","calendar-plus","Add to calendar"),("sec","calendar-clock","Propose another time")],
   bar=[("sec","calendar-clock","Reschedule"),("pri","bell","Remind me")], extra="countdown"),
 "reschedule": dict(chip="waiting", title="New time proposed", chipt="Awaiting your answer", step=0,
   happened=f"Saud_GK proposed Fri {t('21:00','19:00')} instead of Thu {t('23:00','21:00')}.",
   next="If you accept, the new time replaces the old one for both of you. If you decline or don't answer, the original time stands. Silence never accepts a change.",
   you=f"Accept, decline, or propose another time before the organizer's limit, Thu {t('20:00','18:00')}.",
   actions=[("pri","check","Accept Fri 21:00"),("sec","x","Decline"),("ghost","calendar-clock","Propose another")],
   bar=[("sec","x","Decline"),("pri","check","Accept new time")], extra="proposal"),
 "checkin": dict(chip="ready", title="Check in now", chipt="Check-in open", step=1,
   happened="Check-in is open for both players.",
   next=f"When you both check in, the host creates the room. Check-in closes at {t('22:55','20:55')}.",
   you="Check in to show you're ready. Then confirm you've read the match settings.",
   actions=[("act","log-in","Check in"),("sec","list-checks","Match settings")],
   bar=[("sec","list-checks","Settings"),("act","log-in","Check in")], extra="settings"),
 "opp-wait": dict(chip="waiting", title="Waiting for Saud to check in", step=1,
   happened=f"You checked in at {t('22:34','20:34')}. Saud_GK hasn't checked in yet.",
   next=f"If Saud checks in by {t('22:55','20:55')}, you continue. If not, you can report a no-show. A no-show report opens a case for the referee; it never gives you the win by itself.",
   you="Stay in the room. You can message Saud.",
   actions=[("sec","message-circle","Message Saud"),("sec","user-x","Report no-show","disabled")],
   bar=[("sec","message-circle",""),("act","bell-ring","Nudge Saud")], extra="ready"),
 "host": dict(chip="ready", title="You host: create the room", chipt="Your action", step=2,
   happened="You both checked in. You're the higher seed, so you host (this competition's rule).",
   next="Saud sees the room number and password only after you send them.",
   you="In eFootball, create a Friend Match room with the settings below, then enter its number and password here.",
   actions=[("act","send","Send room details to Saud"),("ghost","repeat","Ask Saud to host instead")],
   bar=[("sec","list-checks","Settings"),("act","send","Send details")], extra="hostform"),
 "room": dict(chip="ready", title="Room ready: join it", chipt="Room ready", step=2,
   happened=f"Saud_GK created the room and sent the details at {t('22:41','20:41')}.",
   next="When you're both in the room, kick off. The platform can't see the game, so it never marks a result on its own.",
   you="Reveal the details, copy them into eFootball and join. If you can't find the room, tell Saud with one tap.",
   actions=[("act","play","I've joined"),("sec","search-x","Can't find the room")],
   bar=[("sec","search-x","Can't find it"),("act","play","I've joined")], extra="roomcode"),
 "playing": dict(chip="progress", title="Game in progress", step=3,
   happened=f"You both marked the room as joined at {t('22:46','20:46')}.",
   next="When the game ends, each of you reports the final score separately. Nothing counts until both reports agree or a referee decides.",
   you="Play. If something goes wrong (disconnect, wrong settings, wrong opponent), tap Problem.",
   actions=[("act","clipboard-pen","Report the result"),("sec","flag","Problem")],
   bar=[("sec","flag","Problem"),("act","clipboard-pen","Report result")], extra=""),
 "report": dict(chip="report", title="Report the final score", step=4,
   happened="Saud_GK has reported. You can't see Saud's score until you send yours.",
   next=f"If both scores match, the game is confirmed. If not, a private case opens with the referee. Report by {t('23:55','21:55')}.",
   you="Enter the score as the game's final screen showed it, add the screenshot, then review and send.",
   actions=[("act","clipboard-pen","Report the result"),("sec","flag","Problem")],
   bar=[("sec","flag","Problem"),("act","clipboard-pen","Report result")], extra="deadline"),
 "sent": dict(chip="waiting", title="Your report is in", step=4,
   happened=f"You reported 2–1 at {t('23:04','21:04')}, with one screenshot.",
   next=f"Saud_GK has until {t('23:55','21:55')}. If Saud doesn't report, the referee reviews your report and evidence. Silence is never treated as agreement, and nobody wins automatically.",
   you="Nothing. You can't edit a report once it's sent. If you made a mistake, ask the referee for a correction.",
   actions=[("sec","undo-2","I sent the wrong score"),("ghost","image-plus","Add evidence")],
   bar=[("sec","undo-2","Wrong score?"),("pri","message-circle","Open chat")], extra="mine"),
 "confirmed": dict(chip="confirmed", title="Result confirmed: you won 2–1", step=5,
   happened=f"Both reports said 2–1 (Rami_Fx–Saud_GK). Confirmed at {t('23:09','21:09')}.",
   next="Game 1 counts. The series is 1–0. Game 2 check-in opens in 10 minutes.",
   you=f"Nothing. If you think a confirmed result is wrong, ask for a correction within 24 hours ({RULE} §7).",
   actions=[("act","arrow-right","Go to game 2"),("ghost","file-warning","Request a correction")],
   bar=[("sec","share-2","Share"),("act","arrow-right","Game 2")], extra="final"),
 "conflict": dict(chip="disputed", title="Reports differ: case A-121 opened", step=4,
   happened="You reported 2–1. Saud_GK reported 1–1. Both reports are now visible to you, Saud and the referee.",
   next="The referee Omar.Ref reviews both reports and the evidence. Neither score counts until the decision.",
   you=f"Add your evidence and a short account in the case by {t('22:40','20:40')} tomorrow.",
   actions=[("act","gavel","Open case A-121"),("sec","image-plus","Add evidence")],
   bar=[("sec","image-plus","Evidence"),("act","gavel","Open case")], extra="both"),
 "noshow": dict(chip="review", title="No-show reported", step=1,
   happened=f"Saud_GK didn't check in by {t('22:55','20:55')}. You reported a no-show at {t('22:56','20:56')}.",
   next="A referee checks the check-in record and the chat, and may contact Saud. The referee decides what happens under this competition's rules. This is not a win.",
   you="Stay available until the referee replies. Add anything that helps (for example messages outside the platform).",
   actions=[("act","gavel","Open case A-124"),("sec","message-circle","Message the referee")],
   bar=[("sec","message-circle",""),("act","gavel","Open case")], extra=""),
 "disconnect": dict(chip="review", title="Disconnection reported", step=3,
   happened="You reported a disconnection: Saud_GK dropped in minute 63 with the score 1–1.",
   next=f"This competition's rule ({RULE} §5.2): replay the remaining minutes from 1–1 in a new room. If either player disagrees with the report, the referee decides.",
   you="Wait for Saud to confirm the disconnect details, then the host creates a new room.",
   actions=[("act","repeat","Start the replay room"),("sec","gavel","Ask the referee")],
   bar=[("sec","gavel","Referee"),("act","repeat","Replay room")], extra="disco"),
 "wrongopp": dict(chip="review", title="Stop: opponent doesn't match", step=2,
   happened="You reported that the player in the room isn't Saud_GK's verified Game ID.",
   next="The referee contacts both of you. Don't play until the referee replies; a game against the wrong account may not count.",
   you="Leave the room. Add a screenshot of the opponent's User Details if you have one.",
   actions=[("act","image-plus","Add screenshot"),("sec","message-circle","Message the referee")],
   bar=[("sec","message-circle",""),("act","image-plus","Add screenshot")], extra=""),
 "badsettings": dict(chip="review", title="Room settings were wrong", step=3,
   happened="You reported that extra time was off, but this competition's rules require it on.",
   next="Before kick-off: leave, and the host recreates the room. After kick-off: the referee decides whether the game stands or is replayed.",
   you="Tell us when you noticed. The referee replies in the match chat.",
   actions=[("act","send","Send details"),("sec","list-checks","See required settings")],
   bar=[("sec","list-checks","Settings"),("act","send","Send details")], extra=""),
 "accident": dict(chip="waiting", title="Correction requested", step=4,
   happened="You told the referee you sent 3–1 by mistake. Your sent report hasn't changed; both versions are kept.",
   next="The referee compares your correction with Saud's report and the evidence. A correction is never applied without the referee.",
   you="Add the final-score screenshot so the referee can check quickly.",
   actions=[("act","image-plus","Add screenshot"),("sec","message-circle","Message the referee")],
   bar=[("sec","message-circle",""),("act","image-plus","Add screenshot")], extra="corr"),
 "upload": dict(chip="waiting", title="Evidence didn't upload", step=4,
   happened="Your score (2–1) was sent. The screenshot failed to upload: the connection dropped at 64%.",
   next="Your report is safe and counts as sent on time. The screenshot is still required by this competition's rules.",
   you=f"Retry the upload before {t('23:55','21:55')}. If it keeps failing, try another file or Wi-Fi.",
   actions=[("act","rotate-ccw","Retry upload"),("sec","image","Choose another file")],
   bar=[("sec","image","Other file"),("act","rotate-ccw","Retry upload")], extra="uplfail"),
 "offline": dict(chip="waiting", title="Offline: report waiting to send", step=4,
   happened=f"You lost connection while sending 2–1 at {t('23:03','21:03')}. Your report is stored on this phone.",
   next="It sends automatically when you're back online, while this app is open. It isn't sent yet, so it isn't on time until it arrives.",
   you="Keep the app open and reconnect. On iPhone, the app can't send in the background.",
   actions=[("act","refresh-cw","Try now"),("ghost","x","Discard")],
   bar=[("sec","x","Discard"),("act","refresh-cw","Try now")], extra="offline"),
 "deadline": dict(chip="review", title="Report deadline passed", step=4,
   happened=f"You didn't report by {t('23:55','21:55')}. Saud_GK reported 1–2.",
   next="The referee reviews Saud's report and evidence, and may ask you for your account. A missing report isn't an automatic loss either: the referee decides under this competition's rules.",
   you="Add your account and evidence in the case now. It can still help the referee.",
   actions=[("act","gavel","Open case A-127"),("sec","image-plus","Add evidence")],
   bar=[("sec","image-plus","Evidence"),("act","gavel","Open case")], extra=""),
 "referee": dict(chip="review", title="Referee is reviewing", step=4,
   happened="Omar.Ref took case A-121 and asked both of you for the final-score screen.",
   next=f"Evidence closes at {t('22:40','20:40')}. Then Omar.Ref decides and writes the reason.",
   you="Reply in the case. Other players can't see the case.",
   actions=[("act","gavel","Open case A-121"),("sec","image-plus","Add evidence")],
   bar=[("sec","image-plus","Evidence"),("act","gavel","Open case")], extra=""),
 "decided": dict(chip="decided", title="Referee decided: 2–1 to Rami_Fx", step=5,
   happened=f"Omar.Ref decided case A-121 at {t('23:12','21:12')}: 2–1. Reason: both screenshots show 2–1; Saud's 1–1 was the score before the 90+2' goal.",
   next="The decision counts now. Either player can appeal once within 24 hours; a different referee hears it.",
   you="Nothing, unless you want to appeal.",
   actions=[("act","arrow-right","Go to game 2"),("ghost","scale","Appeal")],
   bar=[("sec","scale","Appeal"),("act","arrow-right","Game 2")], extra="decision"),
 "appeal": dict(chip="review", title="Appeal under review", chipt="Appeal under review", step=5,
   happened="Saud_GK appealed the decision in case A-121.",
   next="Salma.M (not involved in the first decision) reviews the case. Until then, Omar.Ref's decision stands.",
   you="Nothing. You can add a statement to the appeal.",
   actions=[("sec","message-square-plus","Add a statement")],
   bar=[("pri","message-square-plus","Add statement")], extra=""),
 "cancelled": dict(chip="cancelled", title="Match cancelled", step=0,
   happened="The organizer cancelled this match: Saud_GK withdrew from the competition.",
   next=f"What happens to the bracket follows {RULE} §3.4: the organizer advances you or reschedules. It's shown here when they do.",
   you="Nothing.",
   actions=[("sec","trophy","See the bracket")],
   bar=[("pri","trophy","See the bracket")], extra=""),
}

GROUPS = [("Before the match", [("scheduled","Scheduled"),("reschedule","Reschedule proposed"),("cancelled","Cancelled")]),
          ("Getting ready", [("checkin","Check-in open"),("opp-wait","Waiting for opponent"),("host","You host"),("room","Room ready (guest)")]),
          ("Playing and reporting", [("playing","In progress"),("report","Report needed"),("sent","Awaiting opponent"),("offline","Offline, queued"),("upload","Upload failed")]),
          ("Problems", [("noshow","No-show"),("disconnect","Disconnection"),("wrongopp","Wrong opponent"),("badsettings","Wrong settings"),("accident","Wrong score sent"),("deadline","Deadline passed")]),
          ("Resolution", [("confirmed","Confirmed"),("conflict","Reports differ"),("referee","Referee reviewing"),("decided","Referee decision"),("appeal","Appeal")])]

STEPS = ["Scheduled", "Check-in", "Room", "Play", "Report", "Result"]


def btn(kind, ic, label, *rest):
    dis = " disabled" if rest and rest[0] == "disabled" else ""
    al = "" if label else f' aria-label="{ic.replace("-", " ")}"'
    return f'<button type="button" class="btn btn-{kind}"{dis}{al}>{icon(ic)}{label}</button>'


EXTRA = {
 "countdown": f'<div class="roomcode"><div><span class="small">Kick-off in</span><br><span class="cd">1<small>d</small>03<small>h</small>12<small>m</small></span></div>{tz()}</div>',
 "proposal": f'<div class="grid g-2" style="gap:10px"><div class="roomcode"><div><span class="small">Current</span><br><b>Thu {t("23:00","21:00")}</b></div></div><div class="roomcode" style="box-shadow:inset 0 0 0 1px var(--act)"><div><span class="small">Proposed by Saud</span><br><b>Fri {t("21:00","19:00")}</b></div></div></div>',
 "settings": '<dl class="kv" style="background:var(--s2);padding:12px 14px;border-radius:10px"><dt>Match time</dt><dd>10 minutes</dd><dt>Extra time</dt><dd>On</dd><dt>Penalties</dt><dd>On</dd><dt>Condition</dt><dd>Random</dd><dt>Source</dt><dd>Gulf Masters rules v2 §4.1</dd></dl><label class="check"><input type="checkbox"> I\'ve read the match settings</label>',
 "ready": '<ul class="rows" style="background:var(--s2);border-radius:10px"><li style="display:flex;gap:10px;padding:10px 14px"><span class="avatar" style="width:28px;height:28px">R</span><span style="flex:1">Rami_Fx</span>' + chip("ok","Checked in","check") + '</li><li style="display:flex;gap:10px;padding:10px 14px"><span class="avatar" style="width:28px;height:28px">S</span><span style="flex:1">Saud_GK</span>' + chip("mute","Not yet","hourglass") + '</li></ul>',
 "hostform": '<div class="grid g-2" style="gap:10px"><div class="field"><label for="rn">Room number</label><input id="rn" class="input" inputmode="numeric" autocomplete="off"></div><div class="field"><label for="rp">Room password</label><input id="rp" class="input" autocomplete="off"></div></div><p class="small">Shown only to Saud and the referee. Hidden from everyone once the match is final. Never sent in notifications.</p>',
 "roomcode": f'<div class="roomcode"><div><span class="small">Room number</span><br><code aria-label="Room number hidden">•••• ••••</code></div><div style="display:flex;gap:6px"><button class="btn btn-sec btn-s" type="button">{icon("eye")}Reveal</button><button class="btn btn-sec btn-s" type="button" aria-label="Copy room number">{icon("copy")}</button></div></div><div class="roomcode"><div><span class="small">Password</span><br><code aria-label="Password hidden">••••</code></div><button class="btn btn-sec btn-s" type="button" aria-label="Copy password">{icon("copy")}</button></div>',
 "deadline": f'<div class="notice">{icon("eye-off")}<span>Saud_GK can\'t see your score until you send yours, and you can\'t see Saud\'s.</span></div>',
 "mine": f'<div class="roomcode"><div><span class="small">Your report</span><br><span class="prov" style="font-size:18px">2–1 sent</span></div><div style="text-align:right"><span class="small">Saud\'s report</span><br>{chip("wait","Not yet","hourglass")}</div></div>',
 "final": '<div class="roomcode"><span class="score-l">2–1</span><span class="small" style="text-align:right">Rami_Fx – Saud_GK<br>Both reports matched</span></div>',
 "both": '<div class="grid g-2" style="gap:10px"><div class="roomcode"><div><span class="small">You (Rami_Fx)</span><br><span class="score-m">2–1</span></div></div><div class="roomcode"><div><span class="small">Saud_GK</span><br><span class="score-m">1–1</span></div></div></div>',
 "disco": '<dl class="kv" style="background:var(--s2);padding:12px 14px;border-radius:10px"><dt>Who dropped</dt><dd>Saud_GK</dd><dt>Minute</dt><dd>63\'</dd><dt>Score at drop</dt><dd>1–1</dd><dt>Saud confirms</dt><dd>Waiting</dd></dl>',
 "corr": '<div class="grid g-2" style="gap:10px"><div class="roomcode"><div><span class="small">Sent</span><br><span class="prov" style="font-size:16px">3–1 sent</span></div></div><div class="roomcode"><div><span class="small">Your correction</span><br><span class="prov" style="font-size:16px">2–1 requested</span></div></div></div>',
 "uplfail": f'<div class="upl"><div class="row"><span>{icon("image","i i-s")} final-score.jpg · 2.4 MB</span><span style="color:var(--bad);font-weight:600">Failed at 64%</span></div><div class="meter bad"><i style="width:64%"></i></div></div>',
 "offline": f'<div class="upl"><div class="row"><span>{icon("wifi-off","i i-s")} Waiting for connection</span><span class="small">Score 2–1 · 1 screenshot</span></div><div class="meter"><i style="width:0"></i></div></div>',
 "decision": f'<div class="notice gold">{icon("gavel")}<span><b>Decision with reason</b><br>Both screenshots show 2–1. Saud\'s 1–1 matches the score before the 90+2\' goal. Rule applied: Gulf Masters rules v2 §6.1.</span></div>',
}


def render(k):
    d = S[k]
    acts = "".join(btn(*a) for a in d["actions"])
    steps = "".join(f'<li class="{"done" if i < d["step"] else ("now" if i == d["step"] else "")}">{n}</li>' for i, n in enumerate(STEPS))
    return f"""<div class="statehead"><div style="display:flex;flex-direction:column;gap:8px">{st(d["chip"], d.get("chipt"))}<h2 id="sttitle">{d["title"]}</h2></div><span class="small">Game 1 · best of 3</span></div>
<ol class="stepper" style="grid-template-columns:repeat(6,1fr)" aria-label="Step {d['step']+1} of 6">{steps}</ol>
<dl class="explain"><div><dt>What happened</dt><dd>{d["happened"]}</dd></div><div><dt>What happens next</dt><dd>{d["next"]}</dd></div><div><dt>What you need to do</dt><dd>{d["you"]}</dd></div></dl>
{EXTRA.get(d["extra"], "")}<div class="desk-only" style="display:flex;gap:10px;flex-wrap:wrap">{acts}</div>"""


def bar(k):
    return "".join(btn(*b) for b in S[k]["bar"])


def match():
    states = {k: {"main": render(k), "bar": bar(k)} for k in S}
    chat = (ev("", "log-in", "You checked in · 22:34") + ev("", "log-in", "Saud_GK checked in · 22:38")
            + msg("Saud_GK", "Room is up, details sent.", "22:41", av="SG")
            + msg("Rami_Fx", "Joining now", "22:42", me=True, av="R")
            + ev("act", "play", "Both joined the room · 22:46"))
    body = f"""<div class="board" style="--h1:#1f5fbf;--a1:#0f7c8c"><span class="band h"></span><span class="band a"></span>
<div class="side2"><span class="avatar l">R</span><div style="min-width:0"><div class="nm2">Rami_Fx</div><div class="meta2">You · <bdi>فرسان النيل</bdi> · 1688</div></div></div>
<div class="mid2"><span class="small">Gulf Masters · Round of 16</span><span class="score-xl">0–0</span><span class="small">Confirmed games</span></div>
<div class="side2 a"><span class="avatar l">S</span><div style="min-width:0"><div class="nm2">Saud_GK</div><div class="meta2">Gulf Tide · 1702</div></div></div></div>
<div class="wrap room-grid"><div class="section" style="gap:20px">
<section class="actionbox" aria-live="polite" aria-labelledby="sttitle" id="state">{render("scheduled")}</section>
<section aria-labelledby="sr" class="section"><div class="sh2"><h2 id="sr" class="h2">Series</h2><span class="small">First to 2 confirmed games. Game 3 only if needed.</span></div>
<ol class="games panel"><li class="game mine"><span class="gn">1</span><span class="p">Rami_Fx</span><span class="gs">–</span><span class="p r">Saud_GK</span><span class="gst">{chip('act','This game','zap')}</span></li>
<li class="game"><span class="gn">2</span><span class="p">Rami_Fx</span><span class="gs">–</span><span class="p r">Saud_GK</span><span class="gst">{st('scheduled')}</span></li>
<li class="game"><span class="gn">3</span><span class="p">Rami_Fx</span><span class="gs">–</span><span class="p r">Saud_GK</span><span class="gst">{chip('mute','If needed','circle-dashed')}</span></li></ol></section></div>
<section class="panel thread" aria-labelledby="mc" id="chat"><div class="ph"><h2 id="mc" class="h2">Match chat</h2><span class="ptag">{icon('lock')}You, Saud, referee</span></div>
<ol class="msgs" aria-live="polite" aria-label="Messages">{chat}</ol>
<div style="display:flex;gap:6px;padding:0 14px 10px;flex-wrap:wrap"><button class="btn btn-sec btn-s" type="button">Joining now</button><button class="btn btn-sec btn-s" type="button">Can't find the room</button><button class="btn btn-sec btn-s" type="button">Settings are wrong</button></div>{composer('Message Saud and the referee')}</section></div>
<div class="wrap">{demo()}</div>"""
    js = f"""<script>const S={json.dumps(states)};
function show(){{const k=location.hash.slice(1);if(!S[k])return;document.getElementById('state').innerHTML=S[k].main;document.getElementById('bar').innerHTML=S[k].bar;
document.querySelectorAll('[data-proto]').forEach(a=>a.toggleAttribute('aria-current',a.dataset.proto===k))}}
addEventListener('hashchange',show);show();</script>"""
    return shell("Match room", body, "Matches", task=True, task_title="Gulf Masters R16 · game 1",
                 bar=f'<div class="actionbar" id="bar">{bar("scheduled")}</div>', proto=proto_panel("match lifecycle", GROUPS, "scheduled"), extra=js)
