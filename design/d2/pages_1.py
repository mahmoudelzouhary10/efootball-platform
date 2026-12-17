"""Screens 1–5: public home, signed-in home, competition discovery, tournament, bracket."""
from kit import IN_PROG, LIVE_BC, chip, cname, crest, demo, icon, shell

QF = [  # Arab Clan Cup quarter-finals, by kick-off. Clan fixtures: 5 independent games each.
    ("18:00", "QF4", "GLF", "MGR", (3, 1), "final"),
    ("20:00", "QF1", "PHR", "DSH", (2, 1), "onair"),
    ("21:00", "QF2", "NKN", "ATL", (2, 1), "prog"),
    ("22:15", "QF3", "CDR", "SHM", None, "up"),
]


def fx_row(t, code, h, a, sc, st, link="#"):
    status = {"final": chip("ok", "Final, all 5 games confirmed", "check"), "onair": LIVE_BC + " " + chip("mute", "Game 4 of 5"),
              "prog": IN_PROG + " " + chip("act", "Your clan"), "up": chip("mute", "Check-in 21:45", "clock")}[st]
    scs = f"{sc[0]}–{sc[1]}" if sc else "v"
    prov = st in ("onair", "prog")
    sc_html = f'<span class="sc{" tbd" if not sc else ""}">{scs}{"<br><span class=prov>so far</span>" if prov else ""}</span>'
    ms_h = f'<span class="ms hs" style="display:none">{sc[0] if sc else ""}</span>'
    ms_a = f'<span class="ms as" style="display:none">{sc[1] if sc else ""}</span>'
    return f"""<li><a class="fx" href="{link}"><span class="t">{t}<small>{code}</small></span>
<span class="side h">{crest(h)}<span class="trunc">{cname(h)}</span></span>{sc_html}
<span class="side r">{crest(a)}<span class="trunc">{cname(a)}</span></span>{ms_h}{ms_a}<span class="stc">{status}</span></a></li>"""


def fixtures(link_qf2="match-clan.html"):
    return "".join(fx_row(*q, link=link_qf2 if q[1] == "QF2" else "#") for q in QF)


def video(title="QF1 · Pharaohs FC v Desert Hawks", small=False):
    return f"""<div class="video"><div class="pitch"></div>
<div class="bugpos"><div class="scorebug cut" aria-label="Pharaohs 2, Desert Hawks 1, game 4 of 5"><span>{crest('PHR',20)}PHR</span><span class="sc">2 – 1</span><span>DSH{crest('DSH',20)}</span><span class="st">G4</span></div></div>
<span class="play" aria-hidden="true">{icon('play')}</span>
<div class="lowerthird"><span>{LIVE_BC}</span><b>{title}</b><span class="small">Arab Clan Cup, quarter-final. Commentary: Adel &amp; Mona. 1,240 watching</span></div></div>"""


def public():
    body = f"""<div class="wrap page">
<section class="hero-public" aria-labelledby="pt">
<div class="section" style="gap:18px"><p class="label">Competitive eFootball Mobile</p>
<h1 id="pt" class="h1" style="font-size:56px">Every match counts. Every result is checked.</h1>
<p style="font-size:17px;color:var(--ink-2)">Tournaments, leagues and clan fixtures with independent result reporting, referees for disputes, and live broadcasts of the biggest matches.</p>
<div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-pri btn-l" href="auth.html">Create your player profile</a><a class="btn btn-sec btn-l" href="watch.html">{icon('tv')}Watch live</a></div>
<div class="statrow" aria-label="Platform in numbers (demonstration)"><span><b class="num">212</b><span class="small">clans</span></span><span><b class="num">4,860</b><span class="small">players</span></span><span><b class="num">38</b><span class="small">competitions running</span></span></div></div>
<a href="watch.html" aria-label="Watch QF1 live">{video()}</a></section>
<div class="grid g-main">
<section class="panel" aria-labelledby="tn"><div class="ph"><h2 id="tn" class="h2">Tonight: Arab Clan Cup quarter-finals</h2><a href="bracket.html">Bracket</a></div><ul class="fixtures" style="list-style:none;margin:0;padding:0">{fixtures('#')}</ul></section>
<section class="panel" aria-labelledby="hw"><div class="ph"><h2 id="hw" class="h2">How results work</h2></div><ol class="list" style="padding:0">
<li>{icon('eye-off')}<span class="grow"><b>Both players report.</b><br><span class="small">Neither sees the other's report until both are sent.</span></span></li>
<li>{icon('check-check')}<span class="grow"><b>Matching reports confirm the game.</b><br><span class="small">Only confirmed results count in standings and rankings.</span></span></li>
<li>{icon('gavel')}<span class="grow"><b>Different reports open a private case.</b><br><span class="small">A referee decides with the evidence. Silence never wins.</span></span></li></ol></section></div>
<section class="section" aria-labelledby="oc"><header><h2 id="oc" class="h2">Open for registration</h2><a class="more" href="competitions.html">All competitions</a></header>
<div class="grid g-3">{''.join(comp_card(c) for c in COMPS[:3])}</div></section>
{demo()}</div>"""
    return shell("Public home", body, signed_in=False)


COMPS = [
    dict(name="Weekend Open #12", org="Delta Cups", tier=("act", "Verified organizer", "badge-check"), fmt="Individual · single elimination · rated", status=("ok", "Registration open", "door-open"),
         places=(87, 128), when="Starts Sat 18:00 UTC", needs=True),
    dict(name="Arab Clan Cup, Season 1", org="Platform", tier=("gold", "Official", "award"), fmt="Clan · 4 groups → 8-clan knockout · 5 games per fixture", status=("prog", "Quarter-finals live", None),
         places=(16, 16), when="Final Fri 20:00 UTC", needs=True),
    dict(name="Gulf Masters", org="Platform", tier=("gold", "Official", "award"), fmt="Individual · 32 players · best of 3", status=("prog", "Round of 16", None),
         places=(32, 32), when="R16 tonight", needs=True),
    dict(name="Cairo Night Cup", org="Nile Hub", tier=("mute", "Community", "users"), fmt="Individual · 16 players · unrated", status=("ok", "Registration open", "door-open"),
         places=(9, 16), when="Starts Sun 19:00 UTC", needs=False),
    dict(name="Levant Clan League", org="Cedar Esports", tier=("act", "Verified organizer", "badge-check"), fmt="Clan · round robin · 8 clans · rated", status=("mute", "Registration opens Mon", "clock"),
         places=(0, 8), when="Season starts 5 Jan", needs=True),
]


def comp_card(c):
    k, t, i = c["tier"]
    sk, st, si = c["status"]
    s = chip(sk, st, si, dot=si is None, pulse=si is None)
    f, n = c["places"]
    req = (f'<span class="small" style="display:flex;gap:6px;align-items:center">{icon("shield-check","i i-s")}Verified Game ID required</span>' if c["needs"]
           else f'<span class="small" style="display:flex;gap:6px;align-items:center">{icon("shield","i i-s")}Open to all players</span>')
    return f"""<a class="panel" href="tournament.html" style="display:flex;flex-direction:column"><div class="pb" style="display:flex;flex-direction:column;gap:10px;flex:1">
<div style="display:flex;gap:6px;flex-wrap:wrap">{chip(k, t, i)}{s}</div><h3 class="h2" style="font-size:24px">{c['name']}</h3>
<span class="small">{c['fmt']}</span><span class="small">By {c['org']}. {c['when']}</span>{req}
<div style="margin-top:auto;display:flex;flex-direction:column;gap:6px"><div class="meter" role="img" aria-label="{f} of {n} places"><i style="width:{f / n * 100:.0f}%"></i></div><span class="small num">{f} of {n} places</span></div></div></a>"""


def home():
    body = f"""<div class="wrap page">
<section class="actionbox" aria-labelledby="na"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center">
<div><p class="label" style="color:#9cc0ff">Your next action</p><h1 id="na" class="h2" style="font-size:30px">Play game 4 v Badr_Atlas</h1>
<p class="small">Arab Clan Cup QF2, your clan's fixture. Room ready, report by 21:55 UTC.</p></div>
<div style="display:flex;gap:8px"><a class="btn btn-sec" href="match-clan.html#chat">{icon('message-circle')}Chat <span class="unread">2</span></a><a class="btn btn-pri" href="match-clan.html">{icon('door-open')}Open match room</a></div></div>
<ol class="stepper" aria-label="Game 4 progress"><li class="done">Checked in</li><li class="done">Room ready</li><li class="now">Play</li><li>Report</li><li>Confirmed</li></ol></section>
<div class="grid g-main">
<div class="section" style="gap:24px">
<section class="panel" aria-labelledby="mm"><div class="ph"><h2 id="mm" class="h2">Your matches today</h2><a href="match-clan.html">All</a></div>
<ul class="list">
<li>{crest('NKN')}<span class="grow"><b>QF2 game 4: Rami_Fx v Badr_Atlas</b><br><span class="small">Arab Clan Cup. Clan fixture, 5 games, every game is played</span></span>{chip('act','Your move','zap')}</li>
<li>{icon('user')}<span class="grow"><b>Gulf Masters R16: Rami_Fx v Saud_GK</b><br><span class="small">Individual, best of 3. Game 1 under review (case A-121). 23:00 UTC</span></span>{chip('bad','Case open','gavel')}</li></ul></section>
<section class="panel" aria-labelledby="tf"><div class="ph"><h2 id="tf" class="h2">Arab Clan Cup quarter-finals</h2><a href="bracket.html">Bracket</a></div><ul class="fixtures" style="list-style:none;margin:0;padding:0">{fixtures()}</ul></section>
<section class="section" aria-labelledby="wl"><header><h2 id="wl" class="h2">On air</h2><a class="more" href="watch.html">Watch</a></header><a href="watch.html">{video()}</a>
<p class="small">Only matches selected by the platform are broadcast. QF2 and QF3 are in progress or upcoming and show live scores only.</p></section></div>
<aside class="section" style="gap:24px">
<section class="panel" aria-labelledby="nt"><div class="ph"><h2 id="nt" class="h2">For you</h2><a href="notifications.html">All</a></div><ul class="list">
<li>{icon('gavel')}<span class="grow"><b>Case A-121 needs your evidence</b><br><span class="small">Send the final-score screen by 22:40 UTC</span></span></li>
<li>{icon('badge-check')}<span class="grow"><b>Weekend Open #12</b><br><span class="small">You can register: your Game ID is verified</span></span></li>
<li>{icon('megaphone')}<span class="grow"><b>Knockout rules v1.2 published</b><br><span class="small">Unresolved results never count</span></span></li></ul></section>
<section class="panel" aria-labelledby="rk"><div class="ph"><h2 id="rk" class="h2">Rankings</h2><a href="rankings.html">Full table</a></div>
<table class="t"><tbody>{''.join(f'<tr{" class=me" if n=="Rami_Fx" else ""}><td class="pos">{p}</td><td><b>{n}</b> <span class="small">{c}</span></td><td class="n num"><b>{pts}</b></td></tr>' for p,n,c,pts in [(1,'Karim_10','NKN',1842),(2,'Faisal_7','GLF',1810),(3,'Hamza_Lion','ATL',1795),(14,'Rami_Fx','NKN',1688)])}</tbody></table></section>
<section class="panel" aria-labelledby="cl"><div class="ph"><h2 id="cl" class="h2">Your clan</h2><a href="clan.html">Clan page</a></div><div class="pb" style="display:flex;gap:12px;align-items:center">{crest('NKN',44)}<div><b class="uc">{cname('NKN')}</b><br><span class="small">Clan chat: 5 new messages</span></div></div></section>
</aside></div>{demo()}</div>"""
    return shell("Home", body, "Home")


def competitions():
    checks = lambda name, items: f'<fieldset><legend>{name}</legend>' + "".join(f'<label class="check"><input type="checkbox"{" checked" if c else ""}> {t}</label>' for t, c in items) + "</fieldset>"
    body = f"""<div class="wrap page">
<header class="section"><h1 class="h1">Competitions</h1><p class="small">Every competition shows who runs it, the format, and what you need to enter before you register.</p></header>
<div class="grid g-side">
<aside class="panel desk-only" aria-label="Filters"><div class="pb filters">
{checks('Status', [('Registration open', True), ('In progress', False), ('Finished', False)])}
{checks('Format', [('Individual', True), ('Clan', True), ('League', False)])}
{checks('Organizer', [('Official', True), ('Verified organizer', True), ('Community', True)])}
{checks('Entry', [('No verification needed', False), ('Rated', False)])}</div></aside>
<div class="section">
<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><label class="sr" for="q">Search competitions</label><input id="q" class="input" placeholder="Search competitions" style="flex:1;min-width:200px">
<button class="btn btn-sec mobile-only" type="button">{icon('sliders-horizontal')}Filters (3)</button>
<div class="seg desk-only" role="tablist" aria-label="Sort"><button role="tab" aria-selected="true">Starting soon</button><button role="tab" aria-selected="false">Most players</button></div></div>
<div class="grid g-2">{''.join(comp_card(c) for c in COMPS)}</div>
<div class="panel"><div class="empty" style="padding:18px">{icon('search')}<b style="color:var(--ink)">That's everything open right now</b><span>Turn on notifications to hear when new competitions open.</span></div></div>
</div></div>{demo()}</div>"""
    return shell("Competitions", body, "Compete")


def tournament():
    tabs = "".join(f'<a href="{h}"{" aria-current=page" if n == "Overview" else ""}>{n}</a>' for n, h in [("Overview", "tournament.html"), ("Bracket and groups", "bracket.html"), ("Fixtures", "#"), ("Participants", "#"), ("Rules", "#")])
    body = f"""<div class="matchhead"><div class="wrap">
<div class="crumb">{icon('trophy','i i-s')}<a href="competitions.html">Competitions</a> / Arab Clan Cup</div>
<div style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:flex-end"><div><div style="display:flex;gap:6px;margin-bottom:8px">{chip('gold','Official','award')}{IN_PROG}</div>
<h1 class="h1">Arab Clan Cup, Season 1</h1><p class="small">Clan competition. 16 clans, 4 groups of 4; the top 2 of each group go to an 8-clan knockout. Each fixture is 5 independent games.</p></div>
<a class="btn btn-sec" href="bracket.html">{icon('git-fork')}Bracket</a></div>
<nav class="tabs" aria-label="Competition">{tabs}</nav></div></div>
<div class="wrap page"><div class="grid g-main">
<div class="section" style="gap:24px">
<section class="panel" aria-labelledby="st"><div class="ph"><h2 id="st" class="h2">Stage: quarter-finals</h2>{chip('mute','Today')}</div><ul class="fixtures" style="list-style:none;margin:0;padding:0">{fixtures()}</ul></section>
<section class="panel" aria-labelledby="tl"><div class="ph"><h2 id="tl" class="h2">Timeline</h2></div><ol class="list">
<li>{icon('check')}<span class="grow"><b>Registration</b><br><span class="small">Closed 1 Jun. 16 of 16 clans, verified rosters</span></span>{chip('ok','Done','check')}</li>
<li>{icon('check')}<span class="grow"><b>Group stage</b><br><span class="small">3–10 Jun. 24 fixtures, all confirmed</span></span>{chip('ok','Done','check')}</li>
<li>{icon('circle-dot')}<span class="grow"><b>Quarter-finals</b><br><span class="small">Today, 18:00–23:30 UTC</span></span>{IN_PROG}</li>
<li>{icon('circle')}<span class="grow"><b>Semi-finals</b><br><span class="small">Wed 20:00 UTC</span></span></li>
<li>{icon('circle')}<span class="grow"><b>Final</b><br><span class="small">Fri 20:00 UTC, broadcast</span></span></li></ol></section></div>
<aside class="section" style="gap:24px">
<section class="panel" aria-labelledby="el"><div class="ph"><h2 id="el" class="h2">Eligibility</h2></div><div class="pb section">
<div class="notice ok">{icon('shield-check')}<span>You're on Nile Knights' official roster. Your Game ID is verified.</span></div>
<dl class="kv"><dt>Players</dt><dd>Verified Game ID</dd><dt>Clans</dt><dd>Official roster of 6–10 players</dd><dt>Rated</dt><dd>Yes, global clan ranking</dd></dl></div></section>
<section class="panel" aria-labelledby="ru"><div class="ph"><h2 id="ru" class="h2">Key rules</h2><a href="#">Rules v1.2</a></div><ul class="list">
<li>{icon('list-checks')}<span class="grow small">All 5 games of a fixture are played, even after one clan reaches 3 wins.</span></li>
<li>{icon('eye-off')}<span class="grow small">Players report every game. Reports stay hidden until both are sent.</span></li>
<li>{icon('gavel')}<span class="grow small">Different reports open a private case. Nothing counts until a referee decides.</span></li>
<li>{icon('timer')}<span class="grow small">No-show after 10 minutes: tell the referee. Silence never wins.</span></li></ul></section>
<section class="panel" aria-labelledby="og"><div class="ph"><h2 id="og" class="h2">Run by</h2></div><div class="pb" style="display:flex;gap:12px;align-items:center"><span class="avatar">P</span><div><b>Platform competitions team</b><br><span class="small">Referees: Salma.M, Omar.Ref and 4 others</span></div></div></section>
</aside></div>{demo()}</div>"""
    return shell("Tournament", body, "Compete")


def bracket():
    groups = {"A": [("PHR", 9, "+7"), ("GLF", 6, "+3"), ("SHM", 3, "-2"), ("DSH", 0, "-8")], "B": [("NKN", 9, "+9"), ("ATL", 6, "+2"), ("CDR", 3, "-4"), ("MGR", 0, "-7")]}
    def gtable(g, rows):
        tr = "".join(f'<tr class="{"q " if i < 2 else ""}{"me" if t == "NKN" else ""}"><td class="pos">{i+1}</td><td><span style="display:flex;gap:8px;align-items:center">{crest(t,22)}<span class="trunc">{cname(t)}</span></span></td><td class="n">3</td><td class="n hide-s">{3 - i if i < 3 else 0}</td><td class="n hide-s">{gd}</td><td class="n"><b>{pts}</b></td></tr>' for i, (t, pts, gd) in enumerate(rows))
        return f'<section class="panel" aria-labelledby="g{g}"><div class="ph"><h3 id="g{g}" class="h2" style="font-size:20px">Group {g}</h3>{chip("ok","Confirmed","check")}</div><table class="t"><thead><tr><th>#</th><th>Clan</th><th class="n">P</th><th class="n hide-s">W</th><th class="n hide-s">Games +/−</th><th class="n">Pts</th></tr></thead><tbody>{tr}</tbody></table></section>'
    tie = lambda a, b, sa, sb, cls="", note="": f'<div class="tie {cls}"><div class="{"w" if (sa or 0) > (sb or 0) else ("lose" if sa is not None and sa < sb else "")}">{crest(a,18) if a in ("PHR","DSH","NKN","ATL","CDR","SHM","GLF","MGR") else ""}<span class="nm">{cname(a) if len(a)==3 else a}</span><span class="s">{"" if sa is None else sa}</span></div><div class="{"w" if (sb or 0) > (sa or 0) else ("lose" if sb is not None and sb < sa else "")}">{crest(b,18) if b in ("PHR","DSH","NKN","ATL","CDR","SHM","GLF","MGR") else ""}<span class="nm">{cname(b) if len(b)==3 else b}</span><span class="s">{"" if sb is None else sb}</span></div>{note}</div>'
    body = f"""<div class="wrap page"><header class="section"><div class="crumb">{icon('trophy','i i-s')}<a href="tournament.html">Arab Clan Cup, Season 1</a> / Bracket and groups</div><h1 class="h1">Bracket and groups</h1>
<p class="small">4 groups of 4 clans. The top 2 of each group (green) go to the quarter-finals: 8 clans. Live and unconfirmed scores are marked "so far" and never move a clan on.</p></header>
<section class="section" aria-labelledby="ko"><header><h2 id="ko" class="h2">Knockout</h2><span class="small mobile-only">Swipe for later rounds</span></header>
<div class="panel"><div class="pb" style="padding-top:38px"><div class="bracket" role="list" aria-label="Knockout bracket">
<div class="round" role="listitem"><h4>Quarter-finals · today</h4>{tie('GLF','MGR',3,1)}{tie('PHR','DSH',2,1,'live','<span class="chip c-live" style="position:absolute;right:6px;top:-12px">On air</span>')}{tie('NKN','ATL',2,1,'mine')}{tie('CDR','SHM',None,None)}</div>
<div class="round" role="listitem"><h4>Semi-finals · Wed</h4>{tie('Gulf Tide','Winner QF1',None,None)}{tie('Winner QF2','Winner QF3',None,None)}</div>
<div class="round" role="listitem"><h4>Final · Fri</h4>{tie('Winner SF1','Winner SF2',None,None)}</div>
<div class="round" role="listitem"><h4>Champion</h4><div class="tie"><div><span class="nm small">Decided Fri 20:00 UTC</span></div></div></div>
</div><p class="small" style="margin-top:10px">QF1 and QF2 scores are games won so far; all 5 games are played before a winner moves on.</p></div></div></section>
<section class="section" aria-labelledby="gs"><header><h2 id="gs" class="h2">Groups</h2><div class="seg" role="tablist" aria-label="Groups"><button role="tab" aria-selected="true">A–B</button><button role="tab" aria-selected="false">C–D</button></div></header>
<div class="grid g-2">{gtable('A', groups['A'])}{gtable('B', groups['B'])}</div></section>{demo()}</div>"""
    return shell("Bracket", body, "Compete")
