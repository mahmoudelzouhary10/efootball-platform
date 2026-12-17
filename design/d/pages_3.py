"""Screens 12–20: clan, player, rankings, watch, control room, organizer, admin,
notifications, authentication and onboarding."""
from kit import IN_PROG, LIVE_BC, chip, cname, crest, demo, icon, shell
from pages_1 import video
from pages_2 import composer, ev, msg


def clan():
    roster = [("Karim_10", "Leader", 1842, True, True), ("Omar.Shadow", "Co-leader", 1760, True, True), ("Ziad_Goals", "Member", 1734, True, True),
              ("Rami_Fx", "Member", 1688, True, True), ("Tarek.K", "Member", 1650, True, True), ("Hossam.99", "Member", 1602, True, True),
              ("Adham_LongNameForTesting_2027", "Member", 1490, False, False), ("Nour.EG", "Member", 1455, True, False)]
    rows = "".join(f'<tr{" class=me" if n == "Rami_Fx" else ""}><td><span style="display:flex;gap:10px;align-items:center;min-width:0"><span class="avatar" style="width:30px;height:30px;font-size:12px">{n[:1]}</span><span class="trunc" style="max-width:220px"><b>{n}</b></span></span></td><td class="hide-s">{r}</td><td class="n num">{pts}</td>'
                   f'<td>{chip("ok","Verified","shield-check") if ver else chip("mute","Not verified","shield-question")}</td><td class="hide-s">{chip("gold","Official roster","list-checks") if rost else "<span class=small>Member only</span>"}</td></tr>' for n, r, pts, ver, rost in roster)
    body = f"""<div class="matchhead"><div class="wrap"><div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">{crest('NKN',84)}
<div style="flex:1;min-width:220px"><div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap">{chip('act','NKN')}{chip('ok','Recruiting','user-plus')}</div><h1 class="h1 uc">{cname('NKN')}</h1>
<p class="small">Egypt · founded 2024 · 24 members, 6 on the official roster · Leader Karim_10</p></div>
<div style="display:flex;gap:8px"><button class="btn btn-sec" type="button">{icon('bell')}Follow</button><a class="btn btn-pri" href="#">{icon('message-circle')}Clan chat</a></div></div>
<nav class="tabs" aria-label="Clan"><a href="#" aria-current="page">Overview</a><a href="#">Members</a><a href="#">Results</a><a href="#">Achievements</a><a href="#">History</a></nav></div></div>
<div class="wrap page"><div class="grid g-main"><div class="section" style="gap:24px">
<section class="panel" aria-labelledby="up"><div class="ph"><h2 id="up" class="h2">Now and next</h2></div><ul class="list">
<li>{crest('ATL')}<span class="grow"><b>QF2 v Atlas Lions</b><br><span class="small">Arab Clan Cup. 2–1 in games so far, all 5 games played</span></span>{IN_PROG}</li>
<li>{icon('calendar')}<span class="grow"><b>Semi-final v winner of QF3</b><br><span class="small">Wed 20:00 UTC, if Nile Knights win QF2</span></span>{chip('mute','Scheduled','clock')}</li></ul></section>
<section class="panel" aria-labelledby="ro"><div class="ph"><h2 id="ro" class="h2">Members and roster</h2><span class="small">Membership and official-roster eligibility are separate</span></div>
<div style="overflow-x:auto"><table class="t"><thead><tr><th>Player</th><th class="hide-s">Role</th><th class="n">Rating</th><th>Game ID</th><th class="hide-s">Roster</th></tr></thead><tbody>{rows}</tbody></table></div>
<div class="pb"><div class="notice gold">{icon('list-checks')}<span>Official rosters need a verified Game ID. Nour.EG can join the roster once verified.</span></div></div></section></div>
<aside class="section" style="gap:24px">
<section class="panel" aria-labelledby="ss"><div class="ph"><h2 id="ss" class="h2">Season 1</h2></div><div class="pb"><dl class="kv"><dt>Group B</dt><dd>1st, 9 pts</dd><dt>Fixtures</dt><dd>3 W · 0 L</dd><dt>Games</dt><dd class="num">12 W · 3 L</dd><dt>Clan rating</dt><dd class="num">2 140 · #3</dd></dl></div></section>
<section class="panel" aria-labelledby="ac"><div class="ph"><h2 id="ac" class="h2">Achievements</h2></div><ul class="list"><li>{icon('trophy')}<span class="grow"><b>Delta Clan Cup 2026</b><br><span class="small">Champions</span></span></li><li>{icon('medal')}<span class="grow"><b>Egypt Clan League S3</b><br><span class="small">Runners-up</span></span></li></ul></section>
<section class="panel" aria-labelledby="rc"><div class="ph"><h2 id="rc" class="h2">Recruitment</h2></div><div class="pb section"><p class="small">Looking for 2 midfield specialists, rating 1600+, evenings UTC+2.</p><a class="btn btn-sec" href="#">Apply to join</a></div></section>
</aside></div>{demo()}</div>"""
    return shell("Clan", body, "Community")


def player():
    hist = [("W", "Gulf Masters R32", "Rami_Fx 3–1 Mazen.F", "Confirmed"), ("W", "Arab Clan Cup group B", "Rami_Fx 2–0 Tamer.Q", "Confirmed"), ("L", "Weekend Open #11 QF", "Rami_Fx 1–2 Youssef.Z", "Confirmed"), ("W", "Arab Clan Cup group B", "Rami_Fx 4–2 Ilyas_Pro", "Referee decision")]
    rows = "".join(f'<tr><td><span class="form"><b class="{"w" if r == "W" else "l"}">{r}</b></span></td><td>{s}</td><td class="hide-s small">{c}</td><td class="n">{chip("ok" if st == "Confirmed" else "gold", st, "check" if st == "Confirmed" else "gavel")}</td></tr>' for r, c, s, st in hist)
    body = f"""<div class="matchhead"><div class="wrap"><div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap"><span class="avatar l" style="width:84px;height:84px">R</span>
<div style="flex:1;min-width:220px"><div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap">{chip('ok','Game ID verified','shield-check')}{chip('mute','Egypt')}</div><h1 class="h1">Rami_Fx</h1>
<p class="small">{crest('NKN',16)} <bdi>فرسان النيل</bdi> · Member since 2025 · Midfielder main</p></div>
<div style="display:flex;gap:8px"><button class="btn btn-sec" type="button">{icon('user-plus')}Follow</button><a class="btn btn-sec" href="messages.html">{icon('message-circle')}Message</a></div></div>
<div class="statrow" style="margin-top:6px"><span><b class="num">1688</b><span class="small">rating · #14</span></span><span><b class="num">75%</b><span class="small">win rate, 24 matches</span></span><span><b class="num">58</b><span class="small">goals this season</span></span><span><span class="form" style="margin-top:6px"><b class="w">W</b><b class="w">W</b><b class="l">L</b><b class="w">W</b><b class="d">D</b></span><span class="small" style="display:block">recent form</span></span></div></div></div>
<div class="wrap page"><div class="grid g-main"><section class="panel" aria-labelledby="mh"><div class="ph"><h2 id="mh" class="h2">Match history</h2><a href="#">All</a></div><table class="t"><thead><tr><th></th><th>Result</th><th class="hide-s">Competition</th><th class="n">Status</th></tr></thead><tbody>{rows}</tbody></table></section>
<aside class="section" style="gap:24px"><section class="panel" aria-labelledby="ca"><div class="ph"><h2 id="ca" class="h2">Career</h2></div><div class="pb"><dl class="kv"><dt>Titles</dt><dd>1 (Delta Clan Cup, with NKN)</dd><dt>Best finish</dt><dd>Weekend Open #9, final</dd><dt>Clans</dt><dd><bdi>فرسان النيل</bdi> (2025–), Cairo Eagles (2024–25)</dd></dl></div></section>
<section class="panel" aria-labelledby="pr"><div class="ph"><h2 id="pr" class="h2">What's public</h2></div><div class="pb"><p class="small">Others see your name, clan, rating, results and whether your Game ID is verified. Your Game ID number, email and verification evidence stay private.</p></div></section></aside></div>{demo()}</div>"""
    return shell("Player", body, "Community")


def rankings():
    rows = [(1, "Karim_10", "NKN", 1842, 24, "+24", "wwwlw"), (2, "Faisal_7", "GLF", 1810, 31, "+8", "wlwww"), (3, "Hamza_Lion", "ATL", 1795, 28, "−6", "lwwlw"), (4, "Youssef.Z", "MGR", 1771, 22, "+31", "wwwww"),
            (5, "Omar.Shadow", "NKN", 1760, 26, "−12", "lwlww"), (6, "Saud_GK", "GLF", 1702, 29, "+4", "wlwww"), (7, "Nasser.Q", "SHM", 1699, 19, "+15", "wwlww"), (14, "Rami_Fx", "NKN", 1688, 24, "+11", "wwlwd")]
    f = lambda s: "".join(f'<b class="{c}">{c.upper()}</b>' for c in s)
    tr = "".join(f'<tr{" class=me" if n == "Rami_Fx" else ""}><td class="pos">{p}</td><td><span style="display:flex;gap:10px;align-items:center"><b>{n}</b><span class="small hide-s">{crest(c,16)} {c}</span></span></td><td class="n num"><b>{r}</b></td><td class="n hide-s">{m}</td><td class="n num" style="color:{"var(--bad)" if d.startswith("−") else "var(--ok)"}">{d}</td><td class="hide-s"><span class="form">{f(s)}</span></td></tr>' for p, n, c, r, m, d, s in rows)
    body = f"""<div class="wrap page"><header class="section"><h1 class="h1">Global rankings</h1><p class="small">Only confirmed and referee-decided results from rated competitions count. Players need a verified Game ID to appear.</p></header>
<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between"><div class="seg" role="tablist" aria-label="Ranking"><button role="tab" aria-selected="true">Players</button><button role="tab" aria-selected="false">Clans</button></div>
<div style="display:flex;gap:8px"><label class="sr" for="rg">Region</label><select id="rg" class="input" style="min-height:42px;width:auto"><option>All regions</option><option>Egypt</option><option>Gulf</option></select></div></div>
<section class="panel"><div style="overflow-x:auto"><table class="t"><thead><tr><th>#</th><th>Player</th><th class="n">Rating</th><th class="n hide-s">Matches</th><th class="n">7 days</th><th class="hide-s">Form</th></tr></thead><tbody>{tr}</tbody></table></div></section>{demo()}</div>"""
    return shell("Rankings", body, "Compete")


def watch():
    chat = (msg("Mona.Cast", "Game 4 underway, Pharaohs need one more for 3–1", "21:40", "Caster", av="MC")
            + msg("Faisal_7", "what a save 🔥", "21:41", av="F7") + msg("Youssef.Z", "الحارس ده مش طبيعي", "21:41", av="YZ")
            + ev("gold", "shield", "Slow mode is on. Be respectful: moderators are watching."))
    sched = [("22:15", "QF3: Cedars United v صقور الشام", "Arab Clan Cup", chip("mute", "Scheduled", "clock")), ("Wed 20:00", "Semi-finals", "Arab Clan Cup", chip("mute", "Scheduled", "clock")), ("Yesterday", "Weekend Open #11 final", "Replay", chip("act", "Replay", "rotate-ccw"))]
    sl = "".join(f'<li><span class="t" style="font:700 18px var(--display);min-width:84px">{t}</span><span class="grow"><b dir="auto">{n}</b><br><span class="small">{c}</span></span>{s}</li>' for t, n, c, s in sched)
    body = f"""<div class="wrap page" style="gap:20px"><div class="grid g-main" style="align-items:start">
<div class="section" style="gap:14px"><div class="video" role="img" aria-label="Live video: QF1 Pharaohs FC v Desert Hawks"><div class="pitch"></div>
<div class="bugpos"><div class="scorebug cut"><span>{crest('PHR',20)}PHR</span><span class="sc">2 – 1</span><span>DSH{crest('DSH',20)}</span><span class="st">G4 of 5</span></div></div>
<div class="vctl"><button class="iconbtn" type="button" aria-label="Pause">{icon('pause')}</button><button class="iconbtn" type="button" aria-label="Mute">{icon('volume-2')}</button><span class="chip c-live"><span class="dot"></span>Live</span><span style="flex:1"></span><span class="small" style="color:#fff">1,240 watching</span><button class="iconbtn" type="button" aria-label="Quality">{icon('settings')}</button><button class="iconbtn" type="button" aria-label="Full screen">{icon('maximize')}</button></div></div>
<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><h1 class="h2" style="font-size:30px">QF1: Pharaohs FC v Desert Hawks</h1><p class="small">Arab Clan Cup, Season 1 · Commentary: Adel &amp; Mona · Selected for broadcast by the platform</p></div><div style="display:flex;gap:8px"><button class="btn btn-sec" type="button">{icon('share-2')}Share</button><a class="btn btn-sec" href="match-clan.html">{icon('list')}Fixture</a></div></div>
<section class="panel" aria-labelledby="gm"><div class="ph"><h2 id="gm" class="h2">Fixture: games so far</h2><span class="small">Score overlay uses confirmed results only</span></div><ol class="games">
<li class="game"><span class="gn">1</span><span class="p">Ahmed.Ph</span><span class="gs">2–0</span><span class="p r">Fahad.DH</span><span class="gst">{chip('ok','Confirmed','check')}</span></li>
<li class="game"><span class="gn">2</span><span class="p">Mido_10</span><span class="gs">1–3</span><span class="p r">Saleh_7</span><span class="gst">{chip('ok','Confirmed','check')}</span></li>
<li class="game"><span class="gn">3</span><span class="p">Kareem.P</span><span class="gs">2–1</span><span class="p r">Rakan.D</span><span class="gst">{chip('ok','Confirmed','check')}</span></li>
<li class="game"><span class="gn">4</span><span class="p">Hany.P</span><span class="gs"><span class="prov">On air</span></span><span class="p r">Turki.D</span><span class="gst">{LIVE_BC}</span></li></ol></section></div>
<aside class="panel thread" aria-labelledby="sc" style="position:sticky;top:76px"><div class="ph"><h2 id="sc" class="h2">Live chat</h2><span class="small">Slow mode 10 s</span></div><ol class="msgs" aria-live="polite" aria-label="Messages">{chat}</ol>{composer('Chat about the match')}</aside></div>
<section class="panel" aria-labelledby="ns"><div class="ph"><h2 id="ns" class="h2">Coming up and replays</h2><a href="#">Full schedule</a></div><ul class="list">{sl}</ul></section>{demo()}</div>"""
    return shell("Watch", body, "Watch")


def control_room():
    srcs = [("Caster cam", "Adel & Mona", "ok"), ("Player feed: Hany.P", "Phone capture", "ok"), ("Player feed: Turki.D", "Phone capture", "bad"), ("Break slate", "Static", "mute")]
    sl = "".join(f'<li><span class="grow"><b>{n}</b><br><span class="small">{d}</span></span>{chip("ok","Healthy","activity") if k=="ok" else (chip("bad","Weak signal","triangle-alert") if k=="bad" else chip("mute","Ready"))}<button class="btn btn-sec btn-s" type="button">Cut to</button></li>' for n, d, k in srcs)
    body = f"""<div class="wrap page" style="gap:20px"><header style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap"><div><p class="label">Broadcast control room · operators only</p><h1 class="h1">QF1: Pharaohs FC v Desert Hawks</h1></div>
<div style="display:flex;gap:8px;align-items:center">{LIVE_BC}<span class="small num">01:42:18 on air</span><button class="btn btn-danger" type="button">{icon('square')}End broadcast</button></div></header>
<div class="grid g-main" style="align-items:start"><div class="section" style="gap:16px">
<div class="grid g-2" style="gap:12px"><div><p class="label" style="margin-bottom:6px">Preview</p>{video('Break: game 5 next')}</div><div><p class="label" style="margin-bottom:6px">Program (on air)</p>{video()}</div></div>
<section class="panel" aria-labelledby="src"><div class="ph"><h2 id="src" class="h2">Sources</h2></div><ul class="list">{sl}</ul></section></div>
<aside class="section" style="gap:16px">
<section class="panel" aria-labelledby="ov"><div class="ph"><h2 id="ov" class="h2">Overlay</h2></div><div class="pb section">
<div class="notice">{icon('info')}<span>The score overlay shows confirmed results from the match room. There is no live in-game data feed; a game in play shows "On air", not a score.</span></div>
<label class="check"><input type="checkbox" checked> Scorebug</label><label class="check"><input type="checkbox" checked> Lower third: casters</label><label class="check"><input type="checkbox"> Bracket card</label></div></section>
<section class="panel" aria-labelledby="ap"><div class="ph"><h2 id="ap" class="h2">Selected matches</h2></div><ul class="list">
<li>{icon('check')}<span class="grow"><b>QF1</b><br><span class="small">Selected by the owner · on air</span></span></li>
<li>{icon('clock')}<span class="grow"><b>QF3</b><br><span class="small">Selected by the owner · 22:15 UTC</span></span></li></ul>
<div class="pb"><p class="small">Only matches the owner selects can go on air. Operators can't add matches.</p></div></section>
<section class="panel" aria-labelledby="hl"><div class="ph"><h2 id="hl" class="h2">Stream health</h2></div><div class="pb"><dl class="kv"><dt>Bitrate</dt><dd class="num">6.0 Mbps</dd><dt>Dropped</dt><dd class="num">0.1%</dd><dt>Viewers</dt><dd class="num">1,240</dd><dt>Replay</dt><dd>Recording</dd></dl></div></section></aside></div>{demo()}</div>"""
    return shell("Control room", body, "Watch")


def organizer():
    body = f"""<div class="wrap page"><header style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap"><div><div style="display:flex;gap:6px;margin-bottom:6px">{chip('act','Verified organizer','badge-check')}</div><h1 class="h1">Delta Cups: organizer</h1><p class="small">Organizer tools never include platform administration.</p></div><a class="btn btn-pri" href="#">{icon('plus')}New competition</a></header>
<div class="grid g-main"><div class="section" style="gap:24px">
<section class="panel" aria-labelledby="ac"><div class="ph"><h2 id="ac" class="h2">Needs you now</h2></div><ul class="list">
<li>{icon('user-check')}<span class="grow"><b>12 registrations to check</b><br><span class="small">Weekend Open #12 · 3 have an unverified Game ID and can't enter a rated competition</span></span><a class="btn btn-sec btn-s" href="#">Review</a></li>
<li>{icon('gavel')}<span class="grow"><b>1 case waiting for a referee</b><br><span class="small">You can't decide cases where you have a conflict of interest</span></span><a class="btn btn-sec btn-s" href="#">Assign</a></li>
<li>{icon('megaphone')}<span class="grow"><b>Check-in opens Sat 17:30 UTC</b><br><span class="small">Players get a notification 30 minutes before</span></span><a class="btn btn-sec btn-s" href="#">Edit message</a></li></ul></section>
<section class="panel" aria-labelledby="cp"><div class="ph"><h2 id="cp" class="h2">Your competitions</h2></div><table class="t"><thead><tr><th>Competition</th><th class="hide-s">Format</th><th class="n">Players</th><th>Status</th></tr></thead><tbody>
<tr><td><b>Weekend Open #12</b></td><td class="hide-s small">Individual · rated</td><td class="n num">87 / 128</td><td>{chip('ok','Registration open','door-open')}</td></tr>
<tr><td><b>Weekend Open #11</b></td><td class="hide-s small">Individual · rated</td><td class="n num">128</td><td>{chip('mute','Finished','flag')}</td></tr>
<tr><td><b>Delta Clan Cup 2027</b></td><td class="hide-s small">Clan · 5 games per fixture</td><td class="n num">0 / 16</td><td>{chip('mute','Draft','file-pen')}</td></tr></tbody></table></section></div>
<aside class="section" style="gap:24px"><section class="panel" aria-labelledby="st"><div class="ph"><h2 id="st" class="h2">Standing</h2></div><div class="pb"><dl class="kv"><dt>Tier</dt><dd>Verified since Mar 2026</dd><dt>Completed</dt><dd>11 competitions</dd><dt>Upheld complaints</dt><dd>0</dd><dt>Policy</dt><dd>v2026-12-16 accepted</dd></dl></div></section>
<section class="panel" aria-labelledby="rf"><div class="ph"><h2 id="rf" class="h2">Referees</h2></div><ul class="list"><li><span class="avatar">OR</span><span class="grow"><b>Omar.Ref</b><br><span class="small">Assigned to Weekend Open #12</span></span></li><li><span class="avatar">LN</span><span class="grow"><b>Lina.N</b><br><span class="small">Available</span></span></li></ul></section></aside></div>{demo()}</div>"""
    return shell("Organizer", body, "Compete")


def admin():
    cases = [("A-121", "Gulf Masters R16 · game 1", "Omar.Ref", "28 min", "High", "bad"), ("A-118", "Weekend Open #12 · registration", "Unassigned", "2 h", "Normal", "mute"), ("A-115", "Arab Clan Cup · roster change", "Salma.M", "5 h", "Normal", "mute")]
    tr = "".join(f'<tr><td><b>{c}</b></td><td>{d}</td><td class="hide-s">{r}</td><td class="n num">{w}</td><td>{chip(k, p, "flag")}</td></tr>' for c, d, r, w, p, k in cases)
    body = f"""<div class="wrap page"><header class="section"><h1 class="h1">Administration</h1><p class="small">Every decision needs a fresh code and a written reason, and is recorded in the audit log.</p></header>
<div class="grid g-3">
<section class="panel"><div class="pb"><p class="label">Open cases</p><p class="score-l">3</p><p class="small">1 high priority · oldest 5 h</p></div></section>
<section class="panel"><div class="pb"><p class="label">Game ID verifications</p><p class="score-l">7</p><p class="small">2 appeals · 1 ownership claim</p></div></section>
<section class="panel"><div class="pb"><p class="label">System health</p><p class="score-l" style="color:var(--ok)">OK</p><p class="small">Audit anchor sent 07:15 UTC · no failed jobs</p></div></section></div>
<section class="panel" aria-labelledby="cq"><div class="ph" style="flex-wrap:wrap;gap:10px"><h2 id="cq" class="h2">Cases</h2><div style="display:flex;gap:8px;flex-wrap:wrap"><label class="sr" for="cs">Search cases</label><input id="cs" class="input" style="min-height:38px;width:min(220px,100%)" placeholder="Search"><button class="btn btn-sec btn-s" type="button">{icon('filter')}Filter</button></div></div>
<div style="overflow-x:auto"><table class="t"><thead><tr><th>Case</th><th>Subject</th><th class="hide-s">Referee</th><th class="n">Waiting</th><th>Priority</th></tr></thead><tbody>{tr}</tbody></table></div>
<div class="pb"><div class="notice">{icon('shield-alert')}<span>Cases where you have a conflict of interest (your clan, your competition) are marked and can't be decided by you.</span></div></div></section>
<div class="grid g-2"><section class="panel" aria-labelledby="sf"><div class="ph"><h2 id="sf" class="h2">Staff</h2><a href="#">Manage</a></div><ul class="list"><li><span class="avatar">O</span><span class="grow"><b>Owner</b><br><span class="small">MFA on</span></span>{chip('gold','Owner','crown')}</li><li><span class="avatar">S</span><span class="grow"><b>Salma.M</b><br><span class="small">Referee, MFA on</span></span></li><li><span class="avatar">L</span><span class="grow"><b>Lina.N</b><br><span class="small">Admin appointment takes effect in 18 h</span></span>{chip('mute','Pending','hourglass')}</li></ul></section>
<section class="panel" aria-labelledby="au"><div class="ph"><h2 id="au" class="h2">Audit log</h2><a href="#">Verify chain</a></div><ul class="list"><li><span class="grow small"><b style="color:var(--ink)">Omar.Ref</b> assigned to case A-121 · 22:31</span></li><li><span class="grow small"><b style="color:var(--ink)">Salma.M</b> decided case A-104: 1–2 · 21:12</span></li><li><span class="grow small"><b style="color:var(--ink)">Owner</b> selected QF3 for broadcast · 19:02</span></li></ul></section></div>{demo()}</div>"""
    return shell("Administration", body, None)


def notifications():
    groups = [("Needs action", [("gavel", "bad", "Case A-121: add your evidence", "By 22:40 UTC · Gulf Masters R16", "Open case"), ("zap", "act", "Game 4 room is ready", "QF2 · report by 21:55 UTC", "Open")]),
              ("Today", [("check", "ok", "Game 3 confirmed: Ziad_Goals 2–0 Anass_99", "QF2 · 21:28", None), ("badge-check", "act", "You can register for Weekend Open #12", "Your Game ID is verified", None), ("tv", "live", "QF1 is on air", "Arab Clan Cup · 1,240 watching", "Watch")]),
              ("Earlier", [("megaphone", "gold", "Knockout rules v1.2 published", "Arab Clan Cup", None)])]
    out = ""
    for g, items in groups:
        li = "".join(f'<li><span class="chip c-{k}" style="padding:6px">{icon(i)}</span><span class="grow"><b>{t}</b><br><span class="small">{d}</span></span>{f"<a class=\'btn btn-sec btn-s\' href=#>{a}</a>" if a else ""}</li>' for i, k, t, d, a in items)
        out += f'<section class="panel" aria-labelledby="n{g[:3]}"><div class="ph"><h2 id="n{g[:3]}" class="h3">{g}</h2></div><ul class="list">{li}</ul></section>'
    body = f"""<div class="wrap page" style="max-width:760px"><header style="display:flex;justify-content:space-between;align-items:center"><h1 class="h1">Notifications</h1><a class="btn btn-ghost btn-s" href="#">{icon('settings')}Settings</a></header>{out}
<section class="panel"><div class="pb" style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap"><span><b>Get match alerts on your phone</b><br><span class="small">Install the app and turn on notifications. Asked only when you tap.</span></span><a class="btn btn-pri btn-s" href="#">Turn on</a></div></section>{demo()}</div>"""
    return shell("Notifications", body, None)


def auth():
    steps = [("Account", "done"), ("Player profile", "now"), ("Game ID", ""), ("Notifications", "")]
    st = "".join(f'<li class="{s}">{n}</li>' for n, s in steps)
    body = f"""<div class="wrap page"><div class="grid g-2" style="align-items:start">
<section class="panel" aria-labelledby="li"><div class="ph"><h1 id="li" class="h2">Log in</h1></div><form class="pb section" onsubmit="return false">
<div class="field"><label for="u">Email or username</label><input id="u" class="input" autocomplete="username" value="Rami_Fx"></div>
<div class="field"><label for="p">Password</label><input id="p" class="input" type="password" autocomplete="current-password" value="secret-password"></div>
<button class="btn btn-pri btn-l" type="button">Log in</button><div class="divider"></div>
<div class="field"><label for="code">Two-step code</label><input id="code" class="input err" inputmode="numeric" autocomplete="one-time-code" value="12345" aria-invalid="true" aria-describedby="ce"><span id="ce" class="errtext">{icon('circle-alert','i i-s')}That code is 5 digits. Enter the 6-digit code from your authenticator.</span></div>
<a class="small" href="#" style="text-decoration:underline">Lost your phone and your recovery codes?</a></form></section>
<section class="panel" aria-labelledby="ob"><div class="ph"><h2 id="ob" class="h2">Welcome, Rami</h2><span class="small">Step 2 of 4</span></div><div class="pb section">
<ol class="stepper" style="grid-template-columns:repeat(4,1fr)" aria-label="Onboarding">{st}</ol>
<div class="field"><label for="dn">Display name</label><input id="dn" class="input" value="Rami" dir="auto"><span class="hint">Any language. Shown on your profile and in matches.</span></div>
<div class="field"><label for="gid">Game ID</label><input id="gid" class="input" inputmode="numeric" value="4821 0937 5512 6"><span class="hint">The 13-digit User ID from your eFootball profile. You can verify it later; most of the platform is open without it.</span></div>
<div class="field"><label for="cc">Country</label><select id="cc" class="input"><option>Egypt</option></select></div>
<div class="notice">{icon('shield')}<span>We will never ask for your KONAMI password, login, email password or any code.</span></div>
<div style="display:flex;gap:10px"><button class="btn btn-ghost" type="button">Skip for now</button><button class="btn btn-pri" type="button" style="flex:1">Continue</button></div></div></section>
</div>{demo()}</div>"""
    return shell("Log in and onboarding", body, signed_in=False)
