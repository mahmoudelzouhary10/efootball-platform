"""Screens 6–11: individual match room, clan match room, result submission, dispute room,
global chat, direct messages."""
from kit import IN_PROG, LIVE_BC, chip, cname, crest, demo, icon, shell


def msg(who, text, t, role=None, me=False, av=None):
    r = f'<span class="role">{role}</span>' if role else ""
    return f'<li class="msg{" me" if me else ""}"><span class="avatar">{av or who[:2]}</span><div><div class="meta"><b>{who}</b>{r}<span>{t}</span></div><p class="bubble" dir="auto">{text}</p></div></li>'


def ev(kind, ic, text):
    return f'<li class="event {kind}">{icon(ic)}<span>{text}</span></li>'


def composer(ph):
    return f'<form class="composer" onsubmit="return false"><label class="sr" for="c">Message</label><textarea id="c" rows="1" placeholder="{ph}"></textarea><button class="btn btn-pri" type="button" aria-label="Send">{icon("send")}</button></form>'


def counter(who, val, label):
    return f'<div class="counter"><span class="who trunc">{who}</span><span class="ctl"><button type="button" aria-label="{label} goals down">−</button><output aria-label="{label} goals">{val}</output><button type="button" aria-label="{label} goals up">+</button></span></div>'


def report_sheet(game="Game 4 v Badr_Atlas", you="Rami_Fx (you)", opp="Badr_Atlas", context="Arab Clan Cup QF2, clan fixture"):
    return f"""<div class="scrim" id="report" role="dialog" aria-modal="true" aria-labelledby="rt"><form class="sheet" onsubmit="return false"><span class="grab" aria-hidden="true"></span>
<div class="sh"><div><p class="label">{context}</p><h2 id="rt" class="h2">Report {game}</h2></div><a class="iconbtn" href="#" aria-label="Close">{icon('x')}</a></div>
<p class="small">Enter the final score of this game as the game showed it.</p>
{counter(you, 2, 'Your')}{counter(opp, 1, 'Opponent')}
<div class="notice">{icon('eye-off')}<span>{opp.split()[0]} won't see your report until they send theirs. If the reports differ, a private case opens with the referee, and nothing counts until it's decided.</span></div>
<label class="dropzone">{icon('image-plus')}<span>Add the final-score screen <span class="small">(required by this competition)</span></span><input type="file" class="sr" accept="image/*"></label><p class="small">The original is seen only by you and the assigned referee. <span class="anno">Proposal O-125, pending</span></p>
<fieldset style="border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:6px"><legend class="label" style="margin-bottom:6px">Something went wrong?</legend>
<label class="check"><input type="checkbox"> The match didn't finish (disconnect or no-show)</label></fieldset>
<div style="display:flex;gap:10px"><a class="btn btn-sec" href="#">Cancel</a><button class="btn btn-pri" type="button" style="flex:1">Review report</button></div>
<p class="small" style="text-align:center">You'll check it before it's sent. A sent report can't be edited.</p></form></div>"""


SHEET_JS = """<script>(function(){const s=document.getElementById('report');if(!s)return;function u(){s.style.display=location.hash==='#report'?'':'none'}addEventListener('hashchange',u);u()})()</script>"""

PANE_JS = """<script>(function(){const p=[...document.querySelectorAll('[data-pane]')],t=[...document.querySelectorAll('[data-tab]')];if(!p.length)return;
const mq=matchMedia('(max-width:760px)');function show(n){if(!p.some(x=>x.dataset.pane===n))n=p[0].dataset.pane;p.forEach(x=>x.hidden=mq.matches&&x.dataset.pane!==n);t.forEach(x=>x.setAttribute('aria-selected',x.dataset.tab===n))}
t.forEach(x=>x.addEventListener('click',e=>{e.preventDefault();history.replaceState(null,'','#'+x.dataset.tab);show(x.dataset.tab)}));
const h=location.hash.slice(1);show(h&&h!=='report'?h:p[0].dataset.pane);mq.addEventListener('change',()=>show(p[0].dataset.pane))})()</script>"""


def panes_tabs(items):
    return '<div class="seg mobile-only" role="tablist" aria-label="Match room" style="display:none;width:100%">' + "".join(
        f'<button type="button" role="tab" data-tab="{k}" style="flex:1;justify-content:center">{n}</button>' for k, n in items) + "</div>"


MOBILE_TABS_CSS = "<style>@media (max-width:760px){.roomtabs{display:flex!important}}</style>"


def clan_room():
    games = [
        (1, "Karim_10", "Yassine_M", "3–1", chip("ok", "Confirmed", "check"), "Both reports matched"),
        (2, "Omar.Shadow", "Hamza_Lion", "1–2", chip("gold", "Referee decision", "gavel"), "Reports differed. Case A-104 decided by Salma.M"),
        (3, "Ziad_Goals", "Anass_99", "2–0", chip("ok", "Confirmed", "check"), "Both reports matched"),
        (4, "Rami_Fx", "Badr_Atlas", "<span class=prov>Playing</span>", chip("act", "Your game", "zap"), "Room ready. Report by 21:55 UTC"),
        (5, "Tarek.K", "Ilyas_Pro", "–", chip("mute", "Scheduled", "clock"), "Played at 22:00 UTC, whatever the score after game 4"),
    ]
    rows = "".join(f'<li class="game{" mine" if n == 4 else ""}"><span class="gn">{n}</span><span class="p trunc">{h}</span><span class="gs">{s}</span><span class="p r trunc">{a}</span><span class="gst">{st}</span><span class="note">{note}</span></li>' for n, h, a, s, st, note in games)
    chat = (ev("ok", "check", "Game 3 confirmed: Ziad_Goals 2–0 Anass_99")
            + ev("", "log-in", "Rami_Fx and Badr_Atlas checked in for game 4")
            + msg("Salma.M", "Game 4 room is ready. Badr hosts. Report within 20 minutes of the final whistle.", "21:31", "Referee")
            + msg("Badr_Atlas", "Room code is in the room panel. Ready when you are.", "21:33")
            + msg("Rami_Fx", "Joining now, one minute.", "21:34", me=True, av="R")
            + msg("Badr_Atlas", "يلا بالتوفيق 👊", "21:34"))
    body = f"""<div class="matchhead"><div class="wrap">
<div class="crumb">{icon('trophy','i i-s')}<a href="tournament.html">Arab Clan Cup</a> / Quarter-final 2 <span class="long">/ Clan fixture of 5 independent games. Referee Salma.M</span></div>
<div class="versus"><div class="who">{crest('NKN',48)}<div style="min-width:0"><div class="nm trunc">{cname('NKN')}</div><div class="sub">Your clan</div></div></div>
<div class="mid"><span class="score-xl">2–1</span><span class="prov">Games won so far · not final</span></div>
<div class="who r">{crest('ATL',48)}<div style="min-width:0"><div class="nm trunc">{cname('ATL')}</div><div class="sub">Group A, 2nd</div></div></div></div>
<div class="seg roomtabs" role="tablist" aria-label="Match room" style="display:none">
<button role="tab" type="button" data-tab="game" style="flex:1;justify-content:center">Your game</button><button role="tab" type="button" data-tab="chat" style="flex:1;justify-content:center">Chat <span class="unread" style="margin-left:6px">2</span></button><button role="tab" type="button" data-tab="games" style="flex:1;justify-content:center">All games</button></div>
</div></div>
<div class="wrap room-grid">
<div class="section" style="gap:20px">
<section class="actionbox" data-pane="game" aria-labelledby="yg"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"><h2 id="yg" class="h2">Your game: game 4</h2>{chip('act','Report by 21:55 UTC','timer')}</div>
<div class="versus" style="gap:10px"><div class="who"><span class="avatar">R</span><div><b>Rami_Fx</b><div class="small">You</div></div></div><span class="label">v</span><div class="who r"><span class="avatar">B</span><div style="min-width:0"><b class="trunc">Badr_Atlas</b><div class="small">11 W, 3 L this season</div></div></div></div>
<ol class="stepper" aria-label="Progress: step 3 of 5"><li class="done">Checked in</li><li class="done">Room ready</li><li class="now">Play</li><li>Report</li><li>Confirmed</li></ol>
<div class="roomcode"><div><span class="small">Room code. Badr_Atlas hosts</span><br><code aria-label="Room code hidden">•••• ••••</code></div><button class="btn btn-sec btn-s" type="button">{icon('eye')}Show</button></div>
<div class="desk-only" style="display:flex;gap:10px"><a class="btn btn-pri btn-l" href="#report" style="flex:1">{icon('clipboard-check')}Report the result</a><a class="btn btn-sec btn-l" href="dispute.html">{icon('flag')}Problem</a></div></section>
<section class="panel" data-pane="games" aria-labelledby="ag"><div class="ph"><h2 id="ag" class="h2">All games</h2><span class="small">Every game is played (rules v1.2)</span></div><ol class="games">{rows}</ol>
<div class="pb"><div class="notice">{icon('info')}<span>The fixture is final only when all 5 games are confirmed. Until then the score is games won so far.</span></div></div></section></div>
<section class="panel thread" data-pane="chat" aria-labelledby="mc"><div class="ph"><h2 id="mc" class="h2">Match chat</h2>{chip('mute','Private','lock')}</div>
<p class="privacy">{icon('lock')}You, Badr_Atlas and the referee. Disputes get their own private case.</p><ol class="msgs" aria-live="polite" aria-label="Messages">{chat}</ol>{composer('Message Badr and the referee')}</section>
</div>
{demo().replace('class="demo"','class="demo wrap"')}
{report_sheet()}{MOBILE_TABS_CSS}"""
    bar = f'<div class="actionbar"><a class="btn btn-sec" href="#chat" data-tab="chat" aria-label="Chat, 2 unread">{icon("message-circle")}<span class="unread">2</span></a><a class="btn btn-pri" href="#report">{icon("clipboard-check")}Report result</a></div>'
    return shell("Clan match room", body, "Matches", task=True, task_title="QF2 · game 4", back="home.html", bar=bar, extra=SHEET_JS + PANE_JS)


def individual_room():
    games = [
        (1, "Rami_Fx", "Saud_GK", '<span class="prov">Differ</span>', chip("bad", "Reports differ", "triangle-alert"), "Case A-121 open. Not counted until the referee decides"),
        (2, "Rami_Fx", "Saud_GK", "–", chip("act", "Next", "zap"), "Check-in opens 22:50 UTC"),
        (3, "Rami_Fx", "Saud_GK", "–", chip("mute", "If needed", "clock"), "Played only if the series is 1–1"),
    ]
    rows = "".join(f'<li class="game"><span class="gn">{n}</span><span class="p trunc">{h}</span><span class="gs" style="font-size:16px">{s}</span><span class="p r trunc">{a}</span><span class="gst">{st}</span><span class="note">{note}</span></li>' for n, h, a, s, st, note in games)
    chat = (ev("bad", "gavel", "Game 1: reports differ. Private case A-121 opened with referee Omar.Ref")
            + msg("Saud_GK", "GG. See you in game 2.", "22:31")
            + msg("Rami_Fx", "GG, my report is in the case.", "22:32", me=True, av="R")
            + ev("", "clock", "Game 2 check-in opens at 22:50 UTC"))
    body = f"""<div class="matchhead"><div class="wrap">
<div class="crumb">{icon('trophy','i i-s')}<a href="#">Gulf Masters</a> / Round of 16 <span class="long">/ Individual, best of 3. Referee Omar.Ref</span></div>
<div class="versus"><div class="who"><span class="avatar l">R</span><div style="min-width:0"><div class="nm trunc">Rami_Fx</div><div class="sub">You · <bdi>{'فرسان النيل'}</bdi></div></div></div>
<div class="mid"><span class="score-xl">0–0</span><span class="small">Confirmed games · first to 2</span></div>
<div class="who r"><span class="avatar l">S</span><div style="min-width:0"><div class="nm trunc">Saud_GK</div><div class="sub">Gulf Tide</div></div></div></div>
<div class="seg roomtabs" role="tablist" aria-label="Match room" style="display:none"><button role="tab" type="button" data-tab="series" style="flex:1;justify-content:center">Series</button><button role="tab" type="button" data-tab="chat" style="flex:1;justify-content:center">Chat</button></div></div></div>
<div class="wrap room-grid"><div class="section" style="gap:20px" data-pane="series">
<div class="notice bad">{icon('gavel')}<span><b>Game 1 is under review.</b> You reported 2–1, Saud reported 1–1. Neither result counts until Omar.Ref decides. <a href="dispute.html" style="color:var(--ink);text-decoration:underline">Open case A-121</a></span></div>
<section class="panel" aria-labelledby="sr"><div class="ph"><h2 id="sr" class="h2">Series, best of 3</h2><span class="small">Ends when one player has 2 confirmed wins</span></div><ol class="games">{rows}</ol></section>
<section class="panel" aria-labelledby="cmp"><div class="ph"><h2 id="cmp" class="h2">Head to head</h2></div><table class="t"><thead><tr><th>Player</th><th class="n">Rating</th><th class="n">This season</th><th>Form</th></tr></thead><tbody>
<tr class="me"><td><b>Rami_Fx</b></td><td class="n">1688</td><td class="n">18 W · 6 L</td><td><span class="form"><b class="w">W</b><b class="w">W</b><b class="l">L</b><b class="w">W</b><b class="d">D</b></span></td></tr>
<tr><td><b>Saud_GK</b></td><td class="n">1702</td><td class="n">21 W · 8 L</td><td><span class="form"><b class="w">W</b><b class="l">L</b><b class="w">W</b><b class="w">W</b><b class="w">W</b></span></td></tr></tbody></table></section></div>
<section class="panel thread" data-pane="chat" aria-labelledby="ic"><div class="ph"><h2 id="ic" class="h2">Match chat</h2>{chip('mute','Private','lock')}</div><ol class="msgs" aria-live="polite" aria-label="Messages">{chat}</ol>{composer('Message Saud and the referee')}</section></div>
{demo().replace('class="demo"','class="demo wrap"')}{MOBILE_TABS_CSS}"""
    bar = f'<div class="actionbar"><a class="btn btn-sec" href="dispute.html">{icon("gavel")}Case A-121</a><button class="btn btn-pri" type="button" disabled>{icon("log-in")}Check in at 22:50</button></div>'
    return shell("Individual match room", body, "Matches", task=True, task_title="Gulf Masters R16", bar=bar, extra=PANE_JS)


def result_submission():
    """The clan room with the report sheet open; the states after sending below it."""
    page = clan_room().replace('<script>(function(){const s=document.getElementById(\'report\')', '<script>(function(){location.hash="report";const s=document.getElementById(\'report\')', 1)
    return page


def result_states():
    states = [
        ("Sent, waiting for Badr", "c-act", "send", "Your report: 2–1. Badr's report is hidden until he sends his. Nothing is counted yet."),
        ("Confirmed", "c-ok", "check", "Both reports say 2–1. The game is confirmed and counts."),
        ("Reports differ", "c-bad", "triangle-alert", "You sent 2–1, Badr sent 1–1. Case A-130 is open with the referee. Nothing counts until it's decided."),
        ("Referee decision", "c-gold", "gavel", "Omar.Ref decided 2–1 after reviewing the evidence. Either player can appeal once within 24 hours."),
        ("No report from Badr", "c-mute", "hourglass", "The deadline passed. The referee reviews the game; a missing report never makes you the winner automatically."),
    ]
    items = "".join(f'<li><span class="chip {k}">{icon(i)}{t}</span><span class="grow small" style="margin-top:2px">{d}</span></li>' for t, k, i, d in states)
    body = f"""<div class="wrap page"><header class="section"><h1 class="h1">Result submission</h1><p class="small">What the player sees after sending a report. A result looks official only when it is confirmed or decided by a referee.</p></header>
<div class="grid g-2"><section class="panel" aria-labelledby="rs"><div class="ph"><h2 id="rs" class="h2">Report states</h2></div><ul class="list">{items}</ul></section>
<section class="panel" aria-labelledby="pv"><div class="ph"><h2 id="pv" class="h2">How a score is shown</h2></div><div class="pb section">
<div style="display:flex;justify-content:space-between;align-items:center"><span>Confirmed</span><span class="score-l">2–1</span></div>
<div style="display:flex;justify-content:space-between;align-items:center"><span>Sent, not confirmed</span><span class="prov" style="font-size:16px">2–1 sent</span></div>
<div style="display:flex;justify-content:space-between;align-items:center"><span>Under review</span><span class="chip c-bad">{icon('gavel')}Case open</span></div>
<p class="small">Standings, rankings and brackets read only confirmed and referee-decided results.</p></div></section></div>{demo()}</div>"""
    return shell("Result states", body, "Matches")


def dispute():
    timeline = (ev("bad", "triangle-alert", "Case A-121 opened: reports differ for game 1")
                + msg("Omar.Ref", "Hi both. I'm reviewing game 1. Please add the final-score screen if you have it, and say briefly what happened. Deadline 22:40 UTC.", "22:31", "Referee", av="OR")
                + msg("Rami_Fx", "Uploaded the final screen. Saud scored in the 88th but I equalised then won it in added time.", "22:33", me=True, av="R")
                + msg("Saud_GK", "الماتش انتهى ١-١، الجول الأخير كان بعد صافرة النهاية", "22:35", av="SG")
                + ev("act", "image", "Rami_Fx added evidence: final-score screen (visible to the referee only)")
                + ev("", "hourglass", "Waiting for Saud_GK's evidence, 22:40 UTC"))
    body = f"""<div class="matchhead"><div class="wrap"><div class="crumb">{icon('gavel','i i-s')}Case A-121 <span class="long">/ Gulf Masters R16, game 1, Rami_Fx v Saud_GK</span></div>
<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center"><h1 class="h1">Case A-121: game 1</h1><div style="display:flex;gap:6px;flex-wrap:wrap">{chip('bad','Under review','gavel')}{chip('mute','Private','lock')}</div></div></div></div>
<div class="wrap room-grid"><div class="section" style="gap:20px">
<section class="panel" aria-labelledby="rp"><div class="ph"><h2 id="rp" class="h2">The two reports</h2><span class="small">Shown now that both were sent</span></div>
<div class="grid g-2" style="padding:16px 18px;gap:12px"><div class="counter" style="flex-direction:column;align-items:flex-start;gap:4px"><span class="small">Rami_Fx (you)</span><span class="score-l">2–1</span><span class="small">Sent 22:28 · 1 screenshot</span></div>
<div class="counter" style="flex-direction:column;align-items:flex-start;gap:4px"><span class="small">Saud_GK</span><span class="score-l">1–1</span><span class="small">Sent 22:30 · no evidence yet</span></div></div></section>
<section class="panel" aria-labelledby="dl"><div class="ph"><h2 id="dl" class="h2">What happens next</h2></div><ol class="list">
<li>{icon('image-plus')}<span class="grow"><b>Evidence until 22:40 UTC</b><br><span class="small">Screenshots and recordings are seen only by the referee and the two players.</span></span></li>
<li>{icon('gavel')}<span class="grow"><b>Omar.Ref decides</b><br><span class="small">Independent of both clans. Decision with a written reason.</span></span></li>
<li>{icon('scale')}<span class="grow"><b>One appeal each, within 24 hours</b><br><span class="small">Decided by a different referee.</span></span></li></ol>
<div class="pb"><div class="notice">{icon('shield')}<span>Game 2 can be played meanwhile. The series score shows confirmed games only.</span></div></div></section></div>
<section class="panel thread" aria-labelledby="cc"><div class="ph"><h2 id="cc" class="h2">Case conversation</h2>{chip('mute','3 people','users')}</div>
<p class="privacy">{icon('lock')}Rami_Fx, Saud_GK and referee Omar.Ref only. Separate from the match chat.</p><ol class="msgs" aria-live="polite" aria-label="Messages">{timeline}</ol>{composer('Write to the referee and Saud')}</section></div>
{demo().replace('class="demo"','class="demo wrap"')}"""
    bar = f'<div class="actionbar"><a class="btn btn-sec" href="#cc">{icon("message-circle")}Chat</a><button class="btn btn-pri" type="button">{icon("image-plus")}Add evidence</button></div>'
    return shell("Dispute case", body, "Matches", task=True, task_title="Case A-121", back="match-individual.html", bar=bar)


def community():
    chans = [("Global", "General chat, English and Arabic", 0, True), ("Match talk", "Tonight's quarter-finals", 12, False), ("Looking for clan", "Recruitment posts", 3, False), ("Help", "Rules and platform questions", 0, False)]
    cl = "".join(f'<li><a class="conv" href="#"{" aria-current=page" if cur else ""}><span class="avatar">{icon("hash","i i-s")}</span><span class="tx"><b>{n}</b><span>{d}</span></span>{f"<span class=unread>{u}</span>" if u else ""}</a></li>' for n, d, u, cur in chans)
    msgs = (msg("Faisal_7", "Who's watching QF1? Pharaohs look sharp tonight", "21:40", av="F7")
            + msg("Youssef.Z", "مين هيكسب الليلة؟ فرسان النيل ولا أسود الأطلس؟", "21:41", av="YZ")
            + msg("Mona.Cast", "We're live on QF1 now, game 4 just kicked off", "21:42", "Caster", av="MC")
            + ev("gold", "megaphone", "Announcement: knockout rules v1.2 are published")
            + msg("Karim_10", "Nile Knights 2–1 up so far, every game still to play 💪", "21:44", av="K1"))
    body = f"""<div class="wrap page" style="gap:16px"><header style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h1 class="h1">Community</h1><a class="btn btn-sec desk-only" href="messages.html">{icon('message-circle')}Direct messages <span class="unread">2</span></a></header>
<nav class="tabs mobile-only" aria-label="Community" style="display:none"><a href="#" aria-current="page">Channels</a><a href="messages.html">Messages <span class="unread">2</span></a><a href="clan.html">Clan chat</a></nav>
<div class="grid g-side">
<aside class="panel desk-only" aria-label="Channels"><div class="ph"><h2 class="h3">Channels</h2></div><ul class="convlist">{cl}</ul></aside>
<section class="panel thread" aria-labelledby="gc"><div class="ph"><div><h2 id="gc" class="h2">Global</h2><span class="small">2,184 online · slow mode 10 s</span></div><div style="display:flex;gap:4px"><button class="iconbtn" type="button" aria-label="Members">{icon('users')}</button><button class="iconbtn" type="button" aria-label="Channel rules">{icon('shield')}</button></div></div>
<p class="privacy">{icon('shield-check')}Public channel. Report a message with its menu; moderators review every report. You can block anyone.</p>
<ol class="msgs" aria-live="polite" aria-label="Messages">{msgs}</ol>{composer('Message #global')}</section></div>{demo()}</div>
<style>@media (max-width:760px){{.tabs.mobile-only{{display:flex!important}}.thread .composer{{position:sticky;bottom:calc(var(--nav-h) + var(--safe-b))}}}}</style>"""
    return shell("Community", body, "Community")


def messages():
    convs = [("QF2 match room", "Badr_Atlas: يلا بالتوفيق 👊", 2, "lock", True), ("Karim_10", "Good luck tonight, take your time", 0, None, False),
             ("فرسان النيل clan chat", "Ziad_Goals: game 3 done ✅", 5, None, False), ("Omar.Ref", "Referee · case A-121", 0, "lock", False), ("Delta Cups", "Organizer: Weekend Open check-in", 0, None, False)]
    cl = "".join(f'<li><a class="conv" href="#"{" aria-current=page" if cur else ""}><span class="avatar">{n[:2]}</span><span class="tx"><b class="trunc" dir="auto">{n}</b><span class="trunc" dir="auto">{last}</span></span>{f"<span class=unread>{u}</span>" if u else (icon(lock,"i i-s") if lock else "")}</a></li>' for n, last, u, lock, cur in convs)
    thread = (msg("Karim_10", "Good luck tonight, take your time", "20:58", av="K1")
              + msg("Rami_Fx", "Thanks captain. Badr plays a high line, I'll go long early.", "21:02", me=True, av="R")
              + msg("Karim_10", "Exactly. And report straight after, don't wait.", "21:03", av="K1"))
    body = f"""<div class="wrap page" style="gap:16px"><h1 class="h1 desk-only">Messages</h1><div class="grid g-side">
<aside class="panel" aria-label="Conversations"><div class="ph"><h2 class="h3">Conversations</h2><button class="iconbtn" type="button" aria-label="New message">{icon('square-pen')}</button></div><ul class="convlist">{cl}</ul></aside>
<section class="panel thread desk-only" aria-labelledby="dm"><div class="ph"><div style="display:flex;gap:10px;align-items:center"><span class="avatar">K1</span><div><h2 id="dm" class="h3">Karim_10</h2><span class="small">Your clan leader</span></div></div><button class="iconbtn" type="button" aria-label="More: block or report">{icon('ellipsis')}</button></div>
<ol class="msgs" aria-live="polite" aria-label="Messages">{thread}</ol>{composer('Message Karim_10')}</section></div>{demo()}</div>"""
    return shell("Messages", body, "Community")
