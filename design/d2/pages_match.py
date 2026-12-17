"""Individual match room: an interactive prototype of the whole lifecycle (match.html).

One scenario model per state drives everything on screen: the series tally in the header, the
game rows, the chat events, the next action and the explainer. Nothing is written twice, so the
header can never disagree with the rows (the capture script asserts this for every state).

Scenario: Gulf Masters, round of 16, Rami_Fx v Saud_GK, best of 3 (first to 2 game wins).
Game 1 kicks off 2026-12-17 21:00 UTC. Game wins are counted separately from goals.
"""
import json

from kit import chip, chatlink, demo, icon, proto_panel, shell, st, t
from pages_2 import composer, ev, msg

RULE = '<a class="rulelink" href="#rules">Gulf Masters rules v2</a>'
K = "2026-12-17T"  # UTC date of game 1

# Game 1 status per state → what the row, the tally and game 2 show.
G1 = {"scheduled": "sched", "reschedule": "sched", "checkin": "sched", "opp-wait": "sched", "host": "sched",
      "room": "sched", "playing": "live", "report": "opp", "sent": "mine", "offline": "draft", "upload": "mine",
      "confirmed": "conf", "conflict": "diff", "noshow": "review", "disconnect": "review", "wrongopp": "review",
      "badsettings": "review", "accident": "review", "deadline": "review", "referee": "diff", "decided": "dec",
      "appeal": "dec", "cancelled": "void"}
FINAL = {"conf", "dec"}        # only these count as a game win

S = {
 "scheduled": dict(chip="scheduled", title="Game 1 scheduled", step=0,
   happened=f"The organizer scheduled game 1 for {t(K+'21:00Z','day')}.",
   next=f"Check-in opens at {t(K+'20:30Z')} and closes at {t(K+'20:55Z')}.",
   you="Nothing yet. If you can't make it, propose another time. The current time stands until Saud accepts.",
   actions=[("sec","calendar-plus","Add to calendar"),("sec","calendar-clock","Propose another time")],
   bar=[("sec","calendar-clock","Reschedule"),("pri","bell","Remind me")], extra="countdown"),
 "reschedule": dict(chip="waiting", chipt="Awaiting your answer", title="Saud proposed a new time", step=0,
   happened=f"Saud_GK proposed {t('2026-12-18T19:00Z','date')} instead of {t(K+'21:00Z','date')}.",
   next="Only your acceptance moves the match. If you decline or don't answer, the original time stands.",
   you=f"Accept, decline, or propose another time before {t(K+'18:00Z','day')}, three hours before kick-off.",
   actions=[("pri","check","Accept new time"),("sec","x","Decline"),("ghost","calendar-clock","Propose another")],
   bar=[("sec","x","Decline"),("pri","check","Accept new time")], extra="proposal"),
 "checkin": dict(chip="ready", chipt="Check-in open", title="Check in now", step=1,
   happened="Check-in is open for both players.",
   next=f"When you both check in, the host creates the room. Check-in closes at {t(K+'20:55Z')}.",
   you="Check in, then confirm you've read the match settings.",
   actions=[("act","log-in","Check in"),("sec","list-checks","Match settings")],
   bar=[("sec","list-checks","Settings"),("act","log-in","Check in")], extra="settings"),
 "opp-wait": dict(chip="waiting", title="Waiting for Saud to check in", step=1,
   happened=f"You checked in at {t(K+'20:34Z')}. Saud_GK hasn't checked in yet.",
   next=f"If Saud checks in by {t(K+'20:55Z')}, you continue. If not, you can report a no-show. That opens a case for the referee; it never gives you the win.",
   you="Stay available.",
   actions=[("act","bell-ring","Nudge Saud"),("sec","user-x","Report no-show","disabled")],
   bar=[("sec","user-x","No-show","disabled"),("act","bell-ring","Nudge Saud")], extra="ready"),
 "host": dict(chip="ready", chipt="Your action", title="You host: create the room", step=2,
   happened="You both checked in. You're the higher seed, so you host under this competition's rules.",
   next="Saud sees the room number and password only after you send them.",
   you="In eFootball, create a Friend Match room with the settings below, then enter its number and password.",
   actions=[("act","send","Send room details"),("ghost","repeat","Ask Saud to host instead")],
   bar=[("sec","list-checks","Settings"),("act","send","Send details")], extra="hostform"),
 "room": dict(chip="ready", chipt="Room ready", title="Room ready: join it", step=2,
   happened=f"Saud_GK created the room and sent the details at {t(K+'20:41Z')}.",
   next="When you're both in the room, kick off. The platform can't see the game and never records a result by itself.",
   you="Reveal the details, copy them into eFootball and join.",
   actions=[("act","play","I've joined"),("sec","search-x","Can't find the room")],
   bar=[("sec","search-x","Can't find it"),("act","play","I've joined")], extra="roomcode"),
 "playing": dict(chip="progress", title="Game 1 in progress", step=3,
   happened=f"You both marked the room as joined at {t(K+'20:46Z')}.",
   next="After the final whistle, each of you reports the score separately. Nothing counts until both reports agree or a referee decides.",
   you="Play. If something goes wrong, tap Problem.",
   actions=[("act","clipboard-pen","Report the result"),("sec","flag","Problem")],
   bar=[("sec","flag","Problem"),("act","clipboard-pen","Report result")], extra=""),
 "report": dict(chip="report", title="Report the final score", step=4,
   happened="Saud_GK has sent a report. Its score stays hidden until you send yours.",
   next=f"If both reports match and the evidence is in, game 1 is confirmed. If not, a private case opens. Report by {t(K+'21:55Z')}.",
   you="Enter the score as the game's final screen showed it, add the screenshot, review, then send.",
   actions=[("act","clipboard-pen","Report the result"),("sec","flag","Problem")],
   bar=[("sec","flag","Problem"),("act","clipboard-pen","Report result")], extra="hidden"),
 "sent": dict(chip="waiting", title="Your report is in", step=4,
   happened=f"The server received your report at {t(K+'21:04Z')}, with its screenshot.",
   next=f"Saud_GK has until {t(K+'21:55Z')}. If Saud doesn't report, the referee reviews. Silence is never agreement, and nobody wins automatically.",
   you="Nothing. A sent report can't be edited; if it's wrong, ask the referee for a correction.",
   actions=[("sec","undo-2","I sent the wrong score")],
   bar=[("sec","undo-2","I sent the wrong score")], extra="rc_sent"),
 "offline": dict(chip="waiting", chipt="Not sent yet", title="Offline: your report is on this phone", step=4,
   happened=f"You lost connection at {t(K+'21:03Z')} while sending. The report is saved on this phone only.",
   next="It sends when you're back online with the app open. Until the server receives it, it isn't on time and doesn't count.",
   you="Keep the app open and reconnect. On iPhone the app can't send in the background.",
   actions=[("act","refresh-cw","Try now"),("ghost","x","Discard draft")],
   bar=[("sec","x","Discard"),("act","refresh-cw","Try now")], extra="rc_draft"),
 "upload": dict(chip="waiting", chipt="Evidence missing", title="Screenshot didn't upload", step=4,
   happened=f"The server received your score at {t(K+'21:04Z')}. The screenshot failed at 64%.",
   next="Your score was received on time. The screenshot is still required; without it the game can't be confirmed, even if the scores match.",
   you=f"Retry before {t(K+'21:55Z')}. If it keeps failing, try another file or Wi-Fi.",
   actions=[("act","rotate-ccw","Retry upload"),("sec","image","Choose another file")],
   bar=[("sec","image","Other file"),("act","rotate-ccw","Retry upload")], extra="rc_fail"),
 "confirmed": dict(chip="confirmed", title="Game 1 confirmed: Rami_Fx 2–1 Saud_GK", step=5,
   happened=f"Both locked reports said 2–1 and both screenshots are in. Confirmed at {t(K+'21:09Z')}.",
   next="Game 1 counts once. The series is 1–0 to Rami_Fx. Game 2 is next.",
   you=f"Nothing. If you think it's wrong, ask for a correction within the window in {RULE} §7.",
   actions=[("act","arrow-right","Go to game 2"),("ghost","file-warning","Request a correction")],
   bar=[("sec","file-warning","Correction"),("act","arrow-right","Game 2")], extra="final"),
 "conflict": dict(chip="disputed", title="Reports differ: case A-121", step=4, deadline="2026-12-18T20:40Z",
   happened="You reported 2–1. Saud_GK reported 1–1. Neither counts: the series stays 0–0.",
   next="One private case is open for you, Saud and the assigned referee, Omar.Ref, who decides with a written reason.",
   you="Add your evidence and a short account in the case before the deadline.",
   actions=[("act","gavel","Open case A-121"),("sec","image-plus","Add evidence")],
   bar=[("sec","image-plus","Evidence"),("act","gavel","Open case")], extra="both"),
 "noshow": dict(chip="review", title="No-show reported: case A-124", step=1,
   happened=f"Saud_GK didn't check in by {t(K+'20:55Z')}. You reported a no-show at {t(K+'20:56Z')}.",
   next="A referee checks the check-in record and the chat, and decides under this competition's rules. This is not a win.",
   you="Stay available until the referee replies.",
   actions=[("act","gavel","Open case A-124")], bar=[("act","gavel","Open case")], extra=""),
 "disconnect": dict(chip="review", title="Disconnection reported", step=3,
   happened="You reported that Saud_GK dropped in minute 63 with the score 1–1.",
   next=f"This competition's rule ({RULE} §5.2): replay the remaining minutes from 1–1 in a new room. If Saud disagrees, the referee decides.",
   you="Wait for Saud to confirm the details. Then the host creates a new room.",
   actions=[("act","repeat","Start the replay room"),("sec","gavel","Ask the referee")],
   bar=[("sec","gavel","Referee"),("act","repeat","Replay room")], extra="disco"),
 "wrongopp": dict(chip="review", title="Stop: opponent doesn't match", step=2,
   happened="You reported that the player in the room isn't Saud_GK's verified Game ID.",
   next="The referee contacts you both. A game against the wrong account may not count, so don't play yet.",
   you="Leave the room. Add a screenshot of the opponent's User Details if you have one.",
   actions=[("act","image-plus","Add screenshot")], bar=[("act","image-plus","Add screenshot")], extra=""),
 "badsettings": dict(chip="review", title="Room settings were wrong", step=3,
   happened="You reported that extra time was off; this competition requires it on.",
   next="Before kick-off: leave, and the host recreates the room. After kick-off: the referee decides whether the game stands.",
   you="Say when you noticed. The referee replies in the private match chat.",
   actions=[("act","send","Send details"),("sec","list-checks","Required settings")],
   bar=[("sec","list-checks","Settings"),("act","send","Send details")], extra=""),
 "accident": dict(chip="review", title="Correction requested", step=4,
   happened="You told the referee you sent 3–1 by mistake. Your sent report is unchanged; both versions are kept.",
   next="The referee compares your correction with Saud's report and the evidence. Only a referee can correct it.",
   you="Add the final-score screenshot so the referee can check quickly.",
   actions=[("act","image-plus","Add screenshot")], bar=[("act","image-plus","Add screenshot")], extra="corr"),
 "deadline": dict(chip="review", title="Report deadline passed: case A-127", step=4,
   happened=f"You didn't report by {t(K+'21:55Z')}. Saud_GK did.",
   next="The referee reviews and may ask for your account. A missing report isn't an automatic result either way.",
   you="Add your account and evidence in the case. It can still help.",
   actions=[("act","gavel","Open case A-127")], bar=[("act","gavel","Open case")], extra=""),
 "referee": dict(chip="review", title="Referee is reviewing case A-121", step=4, deadline="2026-12-18T20:40Z",
   happened="Omar.Ref took the case and asked you both for the final-score screen.",
   next="When evidence closes, Omar.Ref decides and writes the reason. The series stays 0–0 until then.",
   you="Reply in the case. Nobody else can read it.",
   actions=[("act","gavel","Open case A-121"),("sec","image-plus","Add evidence")],
   bar=[("sec","image-plus","Evidence"),("act","gavel","Open case")], extra=""),
 "decided": dict(chip="decided", title="Referee decision: Rami_Fx 2–1 Saud_GK", step=5,
   happened=f"Omar.Ref decided case A-121 at {t('2026-12-18T20:52Z','day')}: both screenshots show 2–1; Saud's 1–1 was the score before the 90+2' goal.",
   next="The decision counts now, once. The series is 1–0 to Rami_Fx and game 2 is next. Either player can appeal once; a different referee hears it.",
   you="Nothing, unless you want to appeal.",
   actions=[("act","arrow-right","Go to game 2"),("ghost","scale","Appeal")],
   bar=[("sec","scale","Appeal"),("act","arrow-right","Game 2")], extra="decision"),
 "appeal": dict(chip="review", chipt="Appeal under review", title="Saud_GK appealed", step=5,
   happened="Saud_GK appealed the decision in case A-121.",
   next="Salma.M, who wasn't involved, reviews it. Until then the decision stands and the series is 1–0.",
   you="Nothing. You can add a statement.",
   actions=[("sec","message-square-plus","Add a statement")], bar=[("pri","message-square-plus","Add statement")], extra=""),
 "cancelled": dict(chip="cancelled", title="Match cancelled", step=0,
   happened="The organizer cancelled this match: Saud_GK withdrew from the competition.",
   next=f"What happens in the bracket follows {RULE} §3.4. It's shown here when the organizer acts.",
   you="Nothing.", actions=[("sec","trophy","See the bracket")], bar=[("pri","trophy","See the bracket")], extra=""),
}
ROUTINE = {"scheduled", "checkin", "opp-wait", "host", "room", "playing", "sent", "confirmed"}

GROUPS = [("Before the match", [("scheduled","Scheduled"),("reschedule","Reschedule proposed"),("cancelled","Cancelled")]),
          ("Getting ready", [("checkin","Check-in open"),("opp-wait","Waiting for opponent"),("host","You host"),("room","Room ready (guest)")]),
          ("Playing and reporting", [("playing","In progress"),("report","Report needed"),("sent","Report received"),("offline","Draft on this phone"),("upload","Evidence upload failed")]),
          ("Problems", [("noshow","No-show"),("disconnect","Disconnection"),("wrongopp","Wrong opponent"),("badsettings","Wrong settings"),("accident","Wrong score sent"),("deadline","Deadline passed")]),
          ("Resolution", [("confirmed","Confirmed"),("conflict","Reports differ"),("referee","Referee reviewing"),("decided","Referee decision"),("appeal","Appeal")])]
STEPS = ["Scheduled", "Check-in", "Room", "Play", "Report", "Result"]


def btn(kind, ic, label, *rest):
    dis = " disabled" if rest and rest[0] == "disabled" else ""
    return f'<button type="button" class="btn btn-{kind}"{dis}>{icon(ic)}{label}</button>'


def rc(rows):
    li = "".join(f'<li class="{k}">{icon({"yes":"circle-check","no":"circle-dashed","fail":"circle-x"}[k])}<span class="grow">{a}</span><span class="small">{b}</span></li>' for k, a, b in rows)
    return f'<ul class="receipt" aria-label="Report status">{li}</ul>'


EXTRA = {
 "countdown": f'<div class="roomcode"><div><span class="small">Kick-off</span><br><b>{t(K+"21:00Z","date")}</b></div></div>',
 "proposal": f'<div class="grid g-2" style="gap:10px"><div class="roomcode"><div><span class="small">Current</span><br><b>{t(K+"21:00Z","date")}</b></div></div><div class="roomcode" style="box-shadow:inset 0 0 0 1px var(--act)"><div><span class="small">Proposed by Saud</span><br><b>{t("2026-12-18T19:00Z","date")}</b></div></div></div>',
 "settings": '<details class="more2"><summary>Match settings (Gulf Masters rules v2 §4.1)</summary><dl class="kv" style="padding:12px 14px"><dt>Match time</dt><dd>10 minutes</dd><dt>Extra time</dt><dd>On</dd><dt>Penalties</dt><dd>On</dd><dt>Condition</dt><dd>Random</dd></dl></details><label class="check"><input type="checkbox"> I\'ve read the match settings</label>',
 "ready": '<ul class="rows" style="background:var(--s2);border-radius:10px"><li style="display:flex;gap:10px;padding:10px 14px"><span style="flex:1">Rami_Fx</span>' + chip("ok","Checked in","check") + '</li><li style="display:flex;gap:10px;padding:10px 14px"><span style="flex:1">Saud_GK</span>' + chip("mute","Not yet","hourglass") + '</li></ul>',
 "hostform": '<div class="grid g-2" style="gap:10px"><div class="field"><label for="rn">Room number</label><input id="rn" class="input" inputmode="numeric" autocomplete="off"></div><div class="field"><label for="rp">Room password</label><input id="rp" class="input" autocomplete="off"></div></div><p class="small">Shown only to Saud and the referee, hidden from everyone once the match is final, never in notifications.</p>',
 "roomcode": f'<div class="roomcode"><div><span class="small">Room number</span><br><code aria-label="Room number hidden">•••• ••••</code></div><div style="display:flex;gap:6px"><button class="btn btn-sec btn-s" type="button">{icon("eye")}Reveal</button><button class="btn btn-sec btn-s" type="button" aria-label="Copy room number">{icon("copy")}</button></div></div>',
 "hidden": f'<div class="notice">{icon("eye-off")}<span>Saud can\'t see your score until you send yours, and you can\'t see Saud\'s.</span></div>',
 "rc_sent": rc([("yes", "Saved on this phone", ""), ("yes", "Received by the server", t(K+"21:04Z")), ("yes", "Screenshot uploaded", t(K+"21:04Z"))]),
 "rc_draft": rc([("yes", "Saved on this phone", t(K+"21:03Z")), ("no", "Received by the server", "Not yet"), ("no", "Screenshot uploaded", "After the score")]),
 "rc_fail": rc([("yes", "Saved on this phone", ""), ("yes", "Received by the server", t(K+"21:04Z")), ("fail", "Screenshot uploaded", "Failed at 64%")]),
 "final": '<div class="roomcode"><span class="score-l">2–1</span><span class="small" style="text-align:right">Goals in game 1 · Rami_Fx–Saud_GK<br>Series (game wins): 1–0</span></div>',
 "both": '<div class="grid g-2" style="gap:10px"><div class="roomcode"><div><span class="small">You reported</span><br><span class="pend" style="font-size:16px">2–1</span></div></div><div class="roomcode"><div><span class="small">Saud_GK reported</span><br><span class="pend" style="font-size:16px">1–1</span></div></div></div>',
 "disco": '<dl class="kv" style="background:var(--s2);padding:12px 14px;border-radius:10px"><dt>Who dropped</dt><dd>Saud_GK</dd><dt>Minute</dt><dd>63\'</dd><dt>Score at drop</dt><dd>1–1</dd><dt>Saud confirms</dt><dd>Waiting</dd></dl>',
 "corr": '<div class="grid g-2" style="gap:10px"><div class="roomcode"><div><span class="small">Sent</span><br><span class="prov" style="font-size:16px">3–1</span></div></div><div class="roomcode"><div><span class="small">Your correction</span><br><span class="prov" style="font-size:16px">2–1 requested</span></div></div></div>',
 "decision": f'<div class="notice gold">{icon("gavel")}<span><b>Decision with reason</b><br>Both screenshots show 2–1. Rule applied: Gulf Masters rules v2 §6.1.</span></div>',
}


def series(k):
    """Rows and tally from the one scenario. A confirmed or decided 2–1 is one game win, counted once."""
    g = G1[k]
    tally = (1, 0) if g in FINAL else (0, 0)
    cell = {"sched": '–', "live": '<span class="pend">Playing</span>', "opp": '<span class="pend">Report needed</span>',
            "mine": '<span class="pend">2–1 · pending</span>', "draft": '<span class="pend">Not sent</span>', "diff": '<span class="diff">Reports differ</span>',
            "review": '<span class="pend">Under review</span>', "conf": '<span class="conf">2–1</span>', "dec": '<span class="dec">2–1</span>', "void": '–'}[g]
    ck = {"sched": ("act", "This game", "zap"), "live": ("prog", "In progress", "gamepad-2"), "opp": ("act", "Report needed", "clipboard-pen"),
          "mine": ("wait", "Pending confirmation", "hourglass"), "draft": ("warn", "Draft on this phone", "wifi-off"), "diff": ("bad", "Disputed", "triangle-alert"),
          "review": ("rev", "Under review", "scale"), "conf": ("ok", "Confirmed", "circle-check"), "dec": ("gold", "Referee decision", "gavel"), "void": ("void", "Cancelled", "circle-slash")}[g]
    g2 = "void" if g == "void" else ("next" if g in FINAL else "sched")
    g2c = {"void": st("cancelled"), "next": chip("act", "Next", "zap"), "sched": st("scheduled")}[g2]
    g3c = st("cancelled") if g == "void" else chip("mute", "If needed", "circle-dashed")
    row = lambda n, cls, status, cell, c: f'<li class="game{cls}" data-game="{n}" data-status="{status}"><span class="gn">{n}</span><span class="p">Rami_Fx</span><span class="gs">{cell}</span><span class="p r">Saud_GK</span><span class="gst">{c}</span></li>'
    rows = (row(1, " mine" if g not in FINAL and g != "void" else "", g, cell, chip(*ck))
            + row(2, " mine" if g2 == "next" else "", g2, "–", g2c) + row(3, "", "ifneeded", "–", g3c))
    return rows, tally


PROG = {"scheduled": 0, "reschedule": 0, "cancelled": 0, "checkin": 1, "opp-wait": 2, "noshow": 2, "host": 3, "room": 4, "wrongopp": 4,
        "playing": 5, "badsettings": 5, "disconnect": 5, "report": 6, "offline": 6, "deadline": 6, "upload": 7, "sent": 7, "accident": 7,
        "confirmed": 8, "conflict": 8, "referee": 9, "decided": 10, "appeal": 11}
SAUD_REPORTED = {"report", "deadline", "confirmed", "conflict", "referee", "decided", "appeal"}
I_REPORTED = {"sent", "upload", "accident", "confirmed", "conflict", "referee", "decided", "appeal"}
CASE = {"conflict", "referee", "decided", "appeal"}


def chat(k):
    p = PROG[k]
    e = []
    if p >= 2: e.append(ev("", "log-in", f"You checked in · {t(K+'20:34Z')}"))
    if k == "noshow": e.append(ev("bad", "user-x", f"No-show reported · case A-124 · {t(K+'20:56Z')}"))
    if p >= 3 and k != "noshow": e.append(ev("", "log-in", f"Saud_GK checked in · {t(K+'20:38Z')}"))
    if p >= 4 and k != "noshow": e.append(msg("Saud_GK", "Room is up, details sent.", t(K + "20:41Z"), av="SG"))
    if k == "wrongopp": e.append(ev("bad", "user-x", "Opponent mismatch reported · case A-125"))
    if p >= 5 and k != "wrongopp": e.append(ev("act", "play", f"Both joined the room · {t(K+'20:46Z')}"))
    if k == "disconnect": e.append(ev("bad", "unplug", "Disconnection reported · minute 63 · 1–1"))
    if k == "badsettings": e.append(ev("bad", "settings-2", "Settings problem reported"))
    if k in SAUD_REPORTED: e.append(ev("", "clipboard-check", "Saud_GK sent a report (score hidden)" if k in ("report", "deadline") else "Saud_GK sent a report"))
    if k in I_REPORTED: e.append(ev("", "clipboard-check", f"You sent a report · {t(K+'21:04Z')}"))
    if k == "deadline": e.append(ev("bad", "timer-off", "Report deadline passed · case A-127"))
    if k == "accident": e.append(ev("", "file-warning", "Correction requested · with the referee"))
    if k == "confirmed": e.append(ev("ok", "circle-check", "Game 1 confirmed: Rami_Fx 2–1 Saud_GK · series 1–0"))
    if k in CASE: e.append(ev("bad", "triangle-alert", "Reports differ · private case A-121 opened"))
    if p >= 9 and k in CASE: e.append(ev("gold", "gavel", "Omar.Ref took case A-121"))
    if k in ("decided", "appeal"): e.append(ev("gold", "gavel", "Referee decision: Rami_Fx 2–1 Saud_GK · series 1–0"))
    if k == "appeal": e.append(ev("", "scale", "Saud_GK appealed · Salma.M reviewing"))
    if k == "cancelled": e.append(ev("", "circle-slash", "Match cancelled by the organizer"))
    if not e: e.append(ev("", "calendar-clock", f"Game 1 scheduled for {t(K+'21:00Z','day')}"))
    return "".join(e)


def render(k):
    d = S[k]
    acts = "".join(btn(*a) for a in d["actions"])
    steps = "".join(f'<li class="{"done" if i < d["step"] else ("now" if i == d["step"] else "")}">{n}</li>' for i, n in enumerate(STEPS))
    dl = ""
    if d.get("deadline"):
        dl = f'<div class="roomcode" style="box-shadow:inset 0 0 0 1px var(--bad)"><div><span class="small">Case deadline: evidence closes</span><br><b>{t(d["deadline"],"date")}</b></div>{chip("bad","Act now","timer")}</div>'
    if k in ROUTINE:
        body = f"""<p class="todo"><b>What you need to do</b>{d["you"]}</p>
<details class="more2"><summary>What happened and what's next</summary><dl class="explain"><div><dt>What happened</dt><dd>{d["happened"]}</dd></div><div><dt>What happens next</dt><dd>{d["next"]}</dd></div></dl></details>"""
    else:
        body = f"""<dl class="explain"><div><dt>What happened</dt><dd>{d["happened"]}</dd></div><div><dt>What happens next</dt><dd>{d["next"]}</dd></div><div><dt>What you need to do</dt><dd>{d["you"]}</dd></div></dl>"""
    return f"""<div class="statehead"><div style="display:flex;flex-direction:column;gap:8px">{st(d["chip"], d.get("chipt"))}<h2 id="sttitle">{d["title"]}</h2></div></div>
{dl}<ol class="stepper" style="grid-template-columns:repeat(6,1fr)" aria-label="Step {d['step']+1} of 6">{steps}</ol>{body}
{EXTRA.get(d["extra"], "")}<div class="desk-only" style="display:flex;gap:10px;flex-wrap:wrap">{acts}</div>"""


def view(k):
    rows, (a, b) = series(k)
    return {"main": render(k), "bar": "".join(btn(*x) for x in S[k]["bar"]), "rows": rows, "tally": f"{a}–{b}", "chat": chat(k)}


def match():
    V = {k: view(k) for k in S}
    v0 = V["scheduled"]
    body = f"""<h1 class="sr">Gulf Masters round of 16: Rami_Fx v Saud_GK, best of 3</h1>
<div class="board"><span class="band h"></span><span class="band a"></span>
<div class="side2"><span class="avatar l">R</span><div style="min-width:0"><div class="nm2">Rami_Fx</div><div class="meta2">You · <bdi>فرسان النيل</bdi> · 1688</div></div></div>
<div class="mid2 tally"><span class="small">Gulf Masters · Round of 16</span><span class="score-xl" id="tally" data-tally="{v0['tally']}">{v0['tally']}</span><small>Game wins · best of 3</small></div>
<div class="side2 a"><span class="avatar l">S</span><div style="min-width:0"><div class="nm2">Saud_GK</div><div class="meta2">Gulf Tide · 1702</div></div></div></div>
<div class="wrap room-grid"><div class="section" style="gap:20px">
<section class="actionbox" aria-live="polite" aria-labelledby="sttitle" id="state">{v0['main']}</section>
<section aria-labelledby="sr" class="section"><div class="sh2"><h2 id="sr" class="h2">Series</h2><span class="small">First to 2 game wins. Goals and penalties decide each game, not the series.</span></div>
<ol class="games panel" id="rows">{v0['rows']}</ol></section></div>
<section class="panel thread" aria-labelledby="mc" id="match-chat"><div class="ph"><h2 id="mc" class="h2">Private match chat</h2><span class="ptag">{icon('lock')}You, Saud, referee</span></div>
<ol class="msgs" aria-live="polite" aria-label="Messages" id="chatlog">{v0['chat']}</ol>
<div style="display:flex;gap:6px;padding:0 14px 10px;flex-wrap:wrap"><button class="btn btn-sec btn-s" type="button">Joining now</button><button class="btn btn-sec btn-s" type="button">Can't find the room</button></div>{composer('Message Saud and the referee')}</section></div>
<div class="wrap">{demo()}</div>"""
    js = f"""<script>const V={json.dumps(V)};
function show(){{const k=location.hash.slice(1);if(!V[k])return;const v=V[k];
state.innerHTML=v.main;bar.innerHTML=v.bar;rows.innerHTML=v.rows;chatlog.innerHTML=v.chat;tally.textContent=v.tally;tally.dataset.tally=v.tally;
document.body.dataset.state=k;document.querySelectorAll('[data-proto]').forEach(a=>a.toggleAttribute('aria-current',a.dataset.proto===k))}}
addEventListener('hashchange',show);show();</script>"""
    return shell("Match room", body, "Matches", task=True, task_title="Gulf Masters R16 · game 1",
                 bar=f'<div class="actionbar" id="bar">{v0["bar"]}</div>', proto=proto_panel("match lifecycle", GROUPS, "scheduled"),
                 extra=js, chat=chatlink())
