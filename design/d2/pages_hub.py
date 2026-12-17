"""Home (five intentions, one product), public page, discovery, tournament, standings."""
from kit import IN_PROG, chip, cname, crest, demo, icon, proto_panel, shell, st, t, tz
from pages_watch import player_frame

COMPS = [("Arab Clan Cup", "Season 1 · quarter-finals tonight", "#8a1c24", "#1d1a18", "gold", "Official", "Clan · groups → knockout · 5 games per fixture", "onair"),
         ("Gulf Masters", "Round of 16 · tonight", "#0f5b66", "#10221f", "gold", "Official", "Individual · knockout · best of 3", "progress"),
         ("Weekend Open #12", "Registration open · Sat 20:00", "#3c4a12", "#141a0b", "act", "Verified organizer", "Individual · single elimination · rated", "ready"),
         ("Levant Clan League", "Round 6 of 14", "#1f3d7a", "#0f1426", "act", "Verified organizer", "Clan · round robin league · draws allowed", "scheduled"),
         ("Cairo Night Cup", "Community · Sun 21:00", "#4a4f59", "#17191d", "mute", "Community", "Individual · unrated", "scheduled")]


def cover(i, href="tournament.html", hero=False):
    n, s, c1, c2, tk, tt, fmt, state = COMPS[i]
    return f"""<a class="cover {'hero' if hero else 'card'}" href="{href}" style="--cc1:{c1};--cc2:{c2}"><div class="cv-in"><div style="display:flex;gap:6px;flex-wrap:wrap">{chip(tk, tt, 'badge-check' if tk != 'mute' else 'users')}{st(state) if state in ('onair',) else ''}</div>
<div><{"h1" if hero else "div"} class="cv-t">{n}</{"h1" if hero else "div"}><div class="cv-s">{s}</div><div class="cv-s" style="margin-top:6px">{fmt}</div></div></div></a>"""


def nextaction():
    return f"""<section class="actionbox" data-for="player clan" aria-labelledby="na"><div class="statehead"><div style="display:flex;flex-direction:column;gap:6px">{st('ready','Check-in open')}<h2 id="na">Check in for game 1</h2></div><span class="cd">00<small>h</small>21<small>m</small></span></div>
<p class="small">Best of 3 · kick-off {t('2026-12-17T21:00Z','day')}</p>
<div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-act" href="match.html#checkin">{icon('log-in')}Check in</a><a class="btn btn-sec" href="match.html#checkin">Open match room</a></div></section>"""


def clanpanel():
    return f"""<section class="section" data-for="clan" aria-labelledby="cl"><div class="sh2"><h2 id="cl" class="h2">Your clan: {cname('NKN')}</h2><a href="clan.html">Clan hub</a></div>
<ul class="rows panel" style="padding:0 4px">
<li class="obl">{icon('list-checks')}<span class="grow"><b>Lineup for QF2 due {t('2026-12-17T20:30Z')}</b><br><span class="small">5 of 5 picked · hidden from Atlas Lions until both are in</span></span>{chip('ok','Submitted','check')}</li>
<li class="obl">{icon('shield-question')}<span class="grow"><b>Nour.EG can't join the roster yet</b><br><span class="small">Game ID not verified · roster locks Fri</span></span><a class="btn btn-sec btn-s" href="clan.html">Remind</a></li>
<li class="obl">{icon('swords')}<span class="grow"><b>QF2 v Atlas Lions · 2–1 so far</b><br><span class="small">Game 4 (Rami_Fx) now · game 5 {t('2026-12-17T22:00Z')} · every game is played</span></span>{IN_PROG}</li></ul></section>"""


def mymatches():
    return f"""<section class="section" data-for="player clan" aria-labelledby="mm"><div class="sh2"><h2 id="mm" class="h2">Your matches</h2>{tz()}</div><ul class="rows panel" style="padding:0 4px">
<li class="schedrow"><span class="when">{t('2026-12-17T21:00Z')}</span><span class="grow"><b>Gulf Masters R16 · Rami_Fx v Saud_GK</b><br><span class="small">Individual · best of 3</span></span>{st('ready','Check-in open')}</li>
<li class="schedrow"><span class="when">{t('2026-12-17T21:40Z')}</span><span class="grow"><b>Arab Clan Cup QF2 · game 4 v Badr_Atlas</b><br><span class="small">Clan fixture · your game</span></span>{st('scheduled')}</li>
<li class="schedrow"><span class="when">Sat</span><span class="grow"><b>Weekend Open #12 · round 1</b><br><span class="small">Draw Sat 19:30</span></span>{chip('mute','Registered','check')}</li></ul></section>"""


def onair():
    return f"""<section class="section" data-for="spectator community player clan" aria-labelledby="oa"><div class="sh2"><h2 id="oa" class="h2">On air now</h2><a href="watch.html">Watch</a></div>{player_frame()}</section>"""


def featured():
    return f"""<section class="section" data-for="spectator community" aria-labelledby="fc"><div class="sh2"><h2 id="fc" class="h2">Big events this week</h2><a href="competitions.html">All</a></div><div class="grid g-3">{cover(0)}{cover(1)}{cover(2)}</div></section>"""


def results():
    rows = [("QF4", "GLF", "MGR", "3–1", "Final, all 5 games confirmed", "confirmed"), ("R16", "Faisal_7", "Mazen.F", "2–0", "Series final", "confirmed"), ("QF2", "NKN", "ATL", "2–1", "Games so far · not final", "progress")]
    li = "".join(f'<li class="schedrow"><span class="when">{r}</span><span class="pair">{crest(h,20) if len(h)==3 else ""}<b>{h}</b><span class="score-m" style="font-size:20px">{s}</span><b>{a}</b>{crest(a,20) if len(a)==3 else ""}</span><span class="small grow">{n}</span>{st(k)}</li>' for r, h, a, s, n, k in rows)
    return f'<section class="section" data-for="spectator community clan" aria-labelledby="rs"><div class="sh2"><h2 id="rs" class="h2">Latest results</h2><a href="bracket.html">Standings</a></div><ul class="rows panel" style="padding:0 4px">{li}</ul></section>'


def community_bits():
    return f"""<section class="grid g-2" data-for="community spectator player" aria-label="Community"><div class="section"><div class="sh2"><h2 class="h2">Talking now</h2><a href="community.html">Community</a></div><ul class="rows panel" style="padding:0 4px">
<li class="obl">{icon('hash')}<span class="grow"><b>Match talk</b><br><span class="small" dir="auto">"مين هيكسب الليلة؟" · 312 messages today</span></span><span class="ptag">{icon('globe')}Public</span></li>
<li class="obl">{icon('user-round-search')}<span class="grow"><b>Looking for clan</b><br><span class="small">18 new posts · 3 match your rating</span></span><span class="ptag">{icon('globe')}Public</span></li></ul></div>
<div class="section"><div class="sh2"><h2 class="h2">This week's milestones</h2><a href="rankings.html">Rankings</a></div><ul class="rows panel" style="padding:0 4px">
<li class="obl">{icon('trophy')}<span class="grow"><b>Youssef.Z won Weekend Open #11</b><br><span class="small">5 wins, 0 losses · rating 1771 (+31)</span></span></li>
<li class="obl">{icon('trending-up')}<span class="grow"><b>Maghreb Stars reach the semi-finals</b><br><span class="small">First time in a platform official event</span></span></li></ul></div></section>"""


def orgpanel():
    return f"""<section class="section" data-for="organizer" aria-labelledby="op"><div class="sh2"><h2 id="op" class="h2">Needs you: Delta Cups</h2><a href="organizer.html">Organizer tools</a></div><ul class="rows panel" style="padding:0 4px">
<li class="obl">{icon('gavel')}<span class="grow"><b>2 cases have no referee</b><br><span class="small">Weekend Open #12 · oldest 38 min</span></span>{chip('bad','Overdue','timer')}</li>
<li class="obl">{icon('user-check')}<span class="grow"><b>12 registrations to check</b><br><span class="small">3 have an unverified Game ID</span></span><a class="btn btn-sec btn-s" href="organizer.html">Review</a></li>
<li class="obl">{icon('calendar-x')}<span class="grow"><b>1 match has no check-ins</b><br><span class="small">Round 1 · Tamer.Q v Nader.S · started 6 min ago</span></span><a class="btn btn-sec btn-s" href="organizer.html">Open</a></li></ul></section>"""


PERSONAS = [("player", "Competitive player"), ("clan", "Clan leader"), ("spectator", "Spectator"), ("organizer", "Organizer"), ("community", "Community member, no matches")]


def home():
    import json
    P = {"player": [f"Gulf Masters R16 v Saud_GK", f"Game 1 of best of 3 · check in by {t('2026-12-17T20:55Z')}", "Good evening, Rami. 1 thing to do now, 2 more matches today."],
         "clan": [f"Arab Clan Cup QF2 v Atlas Lions", f"2–1 in games so far · your game 4 next · report by {t('2026-12-17T21:55Z')}", "Good evening, Karim. 1 roster issue before Friday."],
         "spectator": ["Tonight on the platform", "3 quarter-finals, 1 on air now.", ""],
         "organizer": ["Delta Cups dashboard", "3 things need you before round 1.", ""],
         "community": ["Welcome back, Nour", "No matches for you this week. Here is what is on.", ""]}
    body = f"""<div class="wrap page" style="gap:36px"><header class="section" style="gap:4px"><h1 class="h1" id="hi">{P['player'][0]}</h1><p id="hisub" style="color:var(--ink-2)">{P['player'][1]}</p><p class="small" id="higreet">{P['player'][2]}</p></header>
{nextaction()}{orgpanel()}{clanpanel()}{mymatches()}{onair()}{featured()}{results()}{community_bits()}
<section class="empty panel" data-for="community" aria-label="No matches"><span class="emic">{icon('calendar-search')}</span><b>No matches on your schedule</b><span class="small">Weekend Open #12 has 41 places left and needs no clan.</span><a class="btn btn-pri btn-s" href="competitions.html">Find a competition</a></section>
{demo()}</div>"""
    js = f"""<script>const P={json.dumps(P)};
function show(){{const k=location.hash.slice(1)||'player';if(!P[k])return;document.querySelectorAll('[data-for]').forEach(e=>e.hidden=!e.dataset.for.split(' ').includes(k));
hi.innerHTML=P[k][0];hisub.innerHTML=P[k][1];higreet.textContent=P[k][2];window.__localize&&__localize(document);document.querySelectorAll('[data-proto]').forEach(a=>a.toggleAttribute('aria-current',a.dataset.proto===k))}}addEventListener('hashchange',show);show()</script>"""
    return shell("Home", body, "Home", proto=proto_panel("home by intention", [("View as", PERSONAS)], "player"), extra=js)


def public():
    body = f"""<div class="wrap page" style="gap:48px">
<section class="pubhero" aria-labelledby="ph"><div class="section" style="gap:18px"><h1 id="ph" class="h1" style="font-size:64px">Competitive eFootball Mobile, run properly.</h1>
<p style="font-size:18px;color:var(--ink-2);max-width:46ch">Tournaments, leagues and clan fixtures where both players report every result, conflicts go to an independent referee, and the biggest matches are broadcast live.</p>
<div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-pri btn-l" href="auth.html">Create your player profile</a><a class="btn btn-sec btn-l" href="watch.html">{icon('tv')}Watch live</a></div>
<div class="statrow"><span><b>212</b><span class="small">clans</span></span><span><b>4,860</b><span class="small">players</span></span><span><b>38</b><span class="small">competitions running</span></span></div></div>
<div>{player_frame()}</div></section>
<section class="section" aria-labelledby="ev"><div class="sh2"><h2 id="ev" class="h2">This week</h2><a href="competitions.html">All competitions</a></div><div class="grid g-3">{cover(0)}{cover(1)}{cover(2)}</div></section>
<section class="grid g-3 pillars" aria-label="How it works">
<div>{icon('clipboard-check')}<h2 class="h3">Two reports, every game</h2><p class="small">Each player reports separately and can't see the other's score first. A result counts only when both agree or a referee decides.</p></div>
<div>{icon('gavel')}<h2 class="h3">Independent referees</h2><p class="small">Conflicts open a private case with a referee who isn't connected to either side, and every decision has a written reason.</p></div>
<div>{icon('tv')}<h2 class="h3">Big matches on air</h2><p class="small">Selected matches are broadcast with commentary, live chat and replays.</p></div></section>
{demo()}</div>"""
    return shell("Competitive eFootball Mobile", body, signed_in=False)


def competitions():
    body = f"""<div class="wrap page"><header class="section"><h1 class="h1">Competitions</h1><p class="small">Every competition shows who runs it, the format and what you need to enter.</p></header>
<div style="display:flex;gap:8px;flex-wrap:wrap"><label class="sr" for="q">Search competitions</label><input id="q" class="input" style="max-width:360px" placeholder="Search competitions">
<div class="seg" role="tablist" aria-label="Filter"><button role="tab" aria-selected="true">For you</button><button role="tab" aria-selected="false">Open now</button><button role="tab" aria-selected="false">Clan</button><button role="tab" aria-selected="false">Individual</button></div></div>
<div class="grid g-3">{cover(0)}{cover(1)}{cover(2)}{cover(3)}{cover(4)}</div>
<div class="notice">{icon('info')}<span><b>Official</b> competitions are run by the platform. <b>Verified organizer</b> events are rated and can be appealed to the platform. <b>Community</b> events are unrated.</span></div>{demo()}</div>"""
    return shell("Competitions", body, "Compete")


def tournament():
    body = f"""<div class="wrap page" style="gap:32px">{cover(0, '#', hero=True)}
<nav class="tabs" aria-label="Competition"><a href="#" aria-current="page">Overview</a><a href="bracket.html">Bracket and groups</a><a href="#">Fixtures</a><a href="#">Clans</a><a href="#">Rules v1.2</a><a href="watch.html">Watch</a></nav>
<div class="grid g-main" style="align-items:start"><div class="section" style="gap:28px">
<section class="section" aria-labelledby="td"><div class="sh2"><h2 id="td" class="h2">Quarter-finals tonight</h2>{tz()}</div><ul class="rows panel" style="padding:0 4px">
<li class="schedrow"><span class="when">{t('2026-12-17T20:00Z')}</span><span class="pair">{crest('PHR',22)}<b>PHR</b><span class="score-m" style="font-size:20px">2–1</span><b>DSH</b>{crest('DSH',22)}</span><span class="small grow">Games so far · game 4</span>{st('onair')}</li>
<li class="schedrow"><span class="when">{t('2026-12-17T21:00Z')}</span><span class="pair">{crest('NKN',22)}<b>NKN</b><span class="score-m" style="font-size:20px">2–1</span><b>ATL</b>{crest('ATL',22)}</span><span class="small grow">Games so far · your clan</span>{IN_PROG}</li>
<li class="schedrow"><span class="when">{t('2026-12-17T22:15Z')}</span><span class="pair">{crest('CDR',22)}<b>CDR</b><span class="small">v</span><b>SHM</b>{crest('SHM',22)}</span><span class="small grow">Check-in {t('2026-12-17T21:45Z')}</span>{st('scheduled')}</li>
<li class="schedrow"><span class="when">{t('2026-12-17T18:00Z')}</span><span class="pair">{crest('GLF',22)}<b>GLF</b><span class="score-m" style="font-size:20px">3–1</span><b>MGR</b>{crest('MGR',22)}</span><span class="small grow">Final · all 5 games confirmed</span>{st('confirmed')}</li></ul></section>
<section class="section" aria-labelledby="hn"><h2 id="hn" class="h2">Past champions</h2><div class="cabinet"><div class="plaque">{icon('trophy')}<b>New competition</b><span class="small">Season 1 crowns the first champion on Fri</span></div></div></section></div>
<aside class="section" style="gap:16px"><section class="panel" aria-labelledby="fm"><div class="ph"><h2 id="fm" class="h2">Format</h2><a href="#">Full rules</a></div><div class="pb section">
<div style="display:flex;gap:6px;flex-wrap:wrap"><span class="fmt">{icon('users')}Clan</span><span class="fmt">{icon('table-2')}Groups</span><span class="fmt">{icon('git-fork')}Knockout</span></div>
<dl class="kv"><dt>Fixture</dt><dd>5 independent games, every game played</dd><dt>Fixture winner</dt><dd>Most games won</dd><dt>Draws</dt><dd>A drawn game counts for neither side. A 2–2 fixture is a draw in groups and goes to a decider in knockouts</dd><dt>Decider</dt><dd>One extra game between named players</dd><dt>Evidence</dt><dd>Final-score screenshot from each player</dd><dt>Entry</dt><dd>Verified Game ID for every roster player</dd></dl>
<p class="small">This is this competition's rule set (v1.2). Other competitions set their own.</p></div></section>
<section class="panel" aria-labelledby="pz"><div class="ph"><h2 id="pz" class="h2">Run by</h2></div><div class="pb section"><b>The platform</b><span class="small">Official competition · rated · appeals go to the platform dispute team</span></div></section></aside></div>{demo()}</div>"""
    return shell("Arab Clan Cup", body, "Compete")


def standings():
    grp = [("1", "NKN", 3, 3, 0, 0, "12–3", 9, "q"), ("2", "CDR", 3, 1, 1, 1, "7–8", 4, "q"), ("3", "GLF", 3, 1, 0, 2, "6–9", 3, ""), ("4", "SHM", 3, 0, 1, 2, "5–10", 1, "")]
    tr = "".join(f'<tr class="{q}{" me" if c=="NKN" else ""}"><td class="pos">{p}</td><td><span style="display:flex;gap:8px;align-items:center">{crest(c,20)}{cname(c)}</span></td><td class="n">{pl}</td><td class="n">{w}</td><td class="n">{d}</td><td class="n">{l}</td><td class="n">{g}</td><td class="n"><b>{pt}</b></td></tr>' for p, c, pl, w, d, l, g, pt, q in grp)
    body = f"""<div class="wrap page"><header class="section"><div class="crumb">{icon('trophy','i i-s')}<a href="tournament.html">Arab Clan Cup</a> / Bracket and groups</div><h1 class="h1">Bracket and groups</h1>
<p class="small">Tables and the bracket use confirmed and referee-decided results only. A fixture still being played shows "so far" and never moves a clan on.</p></header>
<section class="section" aria-labelledby="ko"><div class="sh2"><h2 id="ko" class="h2">Knockout</h2><span class="small">Winner of each fixture advances</span></div><div class="bracket panel" style="padding:30px 18px 16px">
<div class="round"><h4>Quarter-finals</h4>
<div class="tie"><div>{crest('GLF',16)}<span class="nm w">Gulf Tide</span><span class="s">3</span></div><div>{crest('MGR',16)}<span class="nm lose">Maghreb Stars</span><span class="s">1</span></div></div>
<div class="tie live"><div>{crest('PHR',16)}<span class="nm">Pharaohs FC</span><span class="s prov">2</span></div><div>{crest('DSH',16)}<span class="nm">Desert Hawks</span><span class="s prov">1</span></div></div>
<div class="tie mine"><div>{crest('NKN',16)}<span class="nm">{cname('NKN')}</span><span class="s prov">2</span></div><div>{crest('ATL',16)}<span class="nm">Atlas Lions</span><span class="s prov">1</span></div></div>
<div class="tie"><div>{crest('CDR',16)}<span class="nm">Cedars United</span><span class="s">–</span></div><div>{crest('SHM',16)}<span class="nm">{cname('SHM')}</span><span class="s">–</span></div></div></div>
<div class="round"><h4>Semi-finals</h4><div class="tie"><div><span class="nm">Gulf Tide</span></div><div><span class="nm lose">Winner QF1</span></div></div><div class="tie"><div><span class="nm lose">Winner QF2</span></div><div><span class="nm lose">Winner QF3</span></div></div></div>
<div class="round"><h4>Final</h4><div class="tie"><div><span class="nm lose">Winner SF1</span></div><div><span class="nm lose">Winner SF2</span></div></div></div></div>
<div style="display:flex;gap:14px;flex-wrap:wrap" class="small"><span><span class="prov">2</span> games so far, not final</span><span>{st('onair')} broadcast</span><span>Teal outline: your clan</span></div></section>
<div class="grid g-2" style="align-items:start"><section class="section" aria-labelledby="ga"><div class="sh2"><h2 id="ga" class="h2">Group B</h2>{st('confirmed','Final')}</div><div class="panel" style="overflow-x:auto"><table class="t"><thead><tr><th>#</th><th>Clan</th><th class="n">P</th><th class="n">W</th><th class="n">D</th><th class="n">L</th><th class="n">Games</th><th class="n">Pts</th></tr></thead><tbody>{tr}</tbody></table></div>
<p class="small">3 points for a fixture win, 1 for a draw (2–2 in a group fixture, rules v1.2 §3). Green bar: qualified. Ties broken by games difference, then head-to-head.</p></section>
<section class="section" aria-labelledby="lg"><h2 id="lg" class="h2">How each format is shown</h2><ul class="rows panel" style="padding:0 4px">
<li class="obl">{icon('user')}<span class="grow"><b>Individual match</b><br><span class="small">One game. Score as the game ended (penalties shown as "(4–3 p)").</span></span></li>
<li class="obl">{icon('layers')}<span class="grow"><b>Best-of series</b><br><span class="small">"Best of 3 · first to 2". Later games marked "if needed".</span></span></li>
<li class="obl">{icon('users')}<span class="grow"><b>Clan fixture</b><br><span class="small">Independent games listed one by one; total is games won.</span></span></li>
<li class="obl">{icon('table-2')}<span class="grow"><b>Groups and leagues</b><br><span class="small">P W D L, points per the competition's rules, tie-break order printed under the table.</span></span></li>
<li class="obl">{icon('git-fork')}<span class="grow"><b>Knockout</b><br><span class="small">Advancement only from a final fixture. A decider is shown as its own game.</span></span></li>
<li class="obl">{icon('gavel')}<span class="grow"><b>Referee decisions</b><br><span class="small">Gold marker on the game, with the case number for participants.</span></span></li></ul></section></div>{demo()}</div>"""
    return shell("Bracket and groups", body, "Compete")
