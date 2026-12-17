"""Clan fixture room (match-clan.html). The tally is computed from the game rows, never typed."""
from kit import chatlink, chip, crest, demo, icon, shell, st, t
from pages_2 import PANE_JS, composer, ev, msg, report_sheet, SHEET_JS

K = "2026-12-17T"
# (game, home player, away player, status, goals home, goals away, note)
GAMES = [(1, "Karim_10", "Yassine_M", "conf", 3, 1, "Both locked reports matched"),
         (2, "Omar.Shadow", "Hamza_Lion", "dec", 1, 2, "Reports differed · case A-104 decided by Salma.M"),
         (3, "Ziad_Goals", "Anass_99", "conf", 2, 0, "Both locked reports matched"),
         (4, "Rami_Fx", "Badr_Atlas", "live", None, None, "Room ready · report by "),
         (5, "Tarek.K", "Ilyas_Pro", "sched", None, None, "Played whatever the score after game 4 (rules v1.2 §2.3)")]


def tally():
    h = sum(1 for g in GAMES if g[3] in ("conf", "dec") and g[4] > g[5])
    a = sum(1 for g in GAMES if g[3] in ("conf", "dec") and g[5] > g[4])
    return h, a


def clan_room():
    h, a = tally()
    rows = ""
    for n, hp, ap, s, gh, ga, note in GAMES:
        cell = {"conf": f'<span class="conf">{gh}–{ga}</span>', "dec": f'<span class="dec">{gh}–{ga}</span>', "live": '<span class="pend">Playing</span>', "sched": "–"}[s]
        c = {"conf": st("confirmed"), "dec": st("decided"), "live": chip("act", "Your game", "zap"), "sched": st("scheduled")}[s]
        nt = note + (t(K + "21:55Z") if n == 4 else "")
        when = f' · {t(K+"22:00Z")}' if n == 5 else ""
        rows += f'<li class="game{" mine" if n == 4 else ""}" data-game="{n}" data-status="{s}"><span class="gn">{n}</span><span class="p trunc">{hp}</span><span class="gs">{cell}</span><span class="p r trunc">{ap}</span><span class="gst">{c}</span><span class="note">{nt}{when}</span></li>'
    log = (ev("ok", "circle-check", "Game 3 confirmed: Ziad_Goals 2–0 Anass_99 · fixture 2–1")
           + ev("", "log-in", "Rami_Fx and Badr_Atlas checked in for game 4")
           + msg("Salma.M", "Game 4 room is ready. Badr hosts. Report within 20 minutes of the final whistle.", t(K + "21:31Z"), "Referee")
           + msg("Badr_Atlas", "Room details are in the room panel. Ready when you are.", t(K + "21:33Z"))
           + msg("Rami_Fx", "Joining now, one minute.", t(K + "21:34Z"), me=True, av="R")
           + msg("Badr_Atlas", "يلا بالتوفيق 👊", t(K + "21:34Z")))
    body = f"""<h1 class="sr">Arab Clan Cup quarter-final 2: Nile Knights v Atlas Lions, clan fixture of 5 games</h1>
<div class="board"><span class="band h"></span><span class="band a"></span>
<div class="side2">{crest('NKN',56)}<div style="min-width:0"><div class="nm2"><bdi>فرسان النيل</bdi></div><div class="tagline">NKN · your clan</div></div></div>
<div class="mid2 tally"><span class="small">Arab Clan Cup · QF2</span><span class="score-xl" id="tally" data-tally="{h}–{a}">{h}–{a}</span><small>Games won so far · not final</small></div>
<div class="side2 a">{crest('ATL',56)}<div style="min-width:0"><div class="nm2">Atlas Lions</div><div class="tagline">ATL</div></div></div></div>
<div class="wrap" style="padding-top:12px"><div class="seg roomtabs" role="tablist" aria-label="Fixture" style="display:none">
<button role="tab" type="button" data-tab="game" style="flex:1;justify-content:center">Your game</button><button role="tab" type="button" data-tab="games" style="flex:1;justify-content:center">All games</button></div></div>
<div class="wrap room-grid"><div class="section" style="gap:20px">
<section class="actionbox" data-pane="game" aria-labelledby="yg"><div class="statehead"><div style="display:flex;flex-direction:column;gap:8px">{st('progress')}<h2 id="yg">Your game: game 4 v Badr_Atlas</h2></div></div>
<p class="todo"><b>What you need to do</b>Play, then report the score by {t(K+'21:55Z')}.</p>
<details class="more2"><summary>What happened and what's next</summary><dl class="explain"><div><dt>What happened</dt><dd>You both joined Badr's room at {t(K+'21:36Z')}.</dd></div><div><dt>What happens next</dt><dd>Each of you reports separately. Game 4 counts only when both locked reports match with evidence, or a referee decides.</dd></div></dl></details>
<div class="roomcode"><div><span class="small">Room number · Badr_Atlas hosts</span><br><code aria-label="Room number hidden">•••• ••••</code></div><button class="btn btn-sec btn-s" type="button">{icon('eye')}Reveal</button></div>
<div class="desk-only" style="display:flex;gap:10px"><a class="btn btn-act btn-l" href="#report" style="flex:1">{icon('clipboard-pen')}Report the result</a><a class="btn btn-sec btn-l" href="#">{icon('flag')}Problem</a></div></section>
<section class="section" data-pane="games" aria-labelledby="ag"><div class="sh2"><h2 id="ag" class="h2">All games</h2><span class="small">Every game is played (rules v1.2)</span></div><ol class="games panel" id="rows">{rows}</ol>
<p class="small">The fixture is final only when every game the rules require is confirmed or decided. Until then the total is games won so far.</p></section></div>
<section class="panel thread" aria-labelledby="mc" id="match-chat"><div class="ph"><h2 id="mc" class="h2">Private match chat</h2><span class="ptag">{icon('lock')}You, Badr, referee</span></div>
<ol class="msgs" aria-live="polite" aria-label="Messages">{log}</ol>{composer('Message Badr and the referee')}</section></div>
<div class="wrap">{demo()}</div>
{report_sheet()}<style>@media (max-width:760px){{.roomtabs{{display:flex!important}}}}</style>"""
    bar = f'<div class="actionbar"><a class="btn btn-sec" href="#">{icon("flag")}Problem</a><a class="btn btn-act" href="#report">{icon("clipboard-pen")}Report result</a></div>'
    return shell("Clan fixture room", body, "Matches", task=True, task_title="QF2 · game 4", back="home.html", bar=bar, extra=SHEET_JS + PANE_JS, chat=chatlink())
