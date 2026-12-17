"""Clan hub (leader view), player profile, community, messages, discovery, notifications,
install guide, network and empty states, organizer dashboard."""
from kit import IN_PROG, chip, cname, crest, demo, icon, shell, st, t, tz
from pages_2 import composer, ev, msg


def clan():
    roster = [("Karim_10", "Leader", 1842, True), ("Omar.Shadow", "Co-leader", 1760, True), ("Ziad_Goals", "Member", 1734, True), ("Rami_Fx", "Member", 1688, True), ("Tarek.K", "Member", 1650, True), ("Adham_LongNameForTesting_2027", "Member", 1490, False), ("Nour.EG", "Member", 1455, False)]
    rows = "".join(f'<tr><td><span style="display:flex;gap:10px;align-items:center;min-width:0"><span class="avatar" style="width:30px;height:30px;font-size:12px">{n[:1]}</span><span class="trunc" style="max-width:220px"><b>{n}</b></span></span></td><td class="hide-s">{r}</td><td class="n num">{p}</td><td>{chip("ok","Verified","shield-check") if v else chip("warn","Not verified","shield-alert")}</td></tr>' for n, r, p, v in roster)
    body = f"""<div class="board profile" style="--h1:#1f5fbf;--a1:#f2c230"><span class="band h"></span><span class="band a" style="opacity:.35"></span>
<div class="side2" style="grid-column:1 / 3">{crest('NKN',64)}<div style="min-width:0"><div class="nm2" style="font-size:40px">{cname('NKN')}</div><div class="meta2">Nile Knights · NKN · Egypt · 24 members · #3 clan rating</div></div></div>
<div class="side2 a" style="align-items:center"><div style="display:flex;gap:8px"><a class="btn btn-sec" href="#">{icon('message-circle')}Clan chat</a><a class="btn btn-pri" href="#">{icon('settings')}Manage</a></div></div></div>
<div class="wrap page" style="gap:32px"><nav class="tabs" aria-label="Clan"><a href="#" aria-current="page">Leader view</a><a href="#">Fixtures</a><a href="#">Roster</a><a href="#">Recruitment</a><a href="#">Trophies</a><a href="#">Public profile</a></nav>
<div class="grid g-main" style="align-items:start"><div class="section" style="gap:28px">
<section class="section" aria-labelledby="ob"><div class="sh2"><h2 id="ob" class="h2">Obligations</h2><span class="small">What the competitions need from your clan</span></div><ul class="rows panel" style="padding:0 4px">
<li class="obl">{icon('list-checks')}<span class="grow"><b>QF2 lineup</b><br><span class="small">Submitted {t('21:12','19:12')} · Atlas Lions submitted · revealed to both</span></span>{st('confirmed','Done')}</li>
<li class="obl">{icon('shield-alert')}<span class="grow"><b>2 roster players need a verified Game ID</b><br><span class="small">Arab Clan Cup roster locks Fri {t('23:59','21:59')}. Unverified players can't be named in a lineup.</span></span><a class="btn btn-sec btn-s" href="#">Remind both</a></li>
<li class="obl">{icon('user-plus')}<span class="grow"><b>3 applications to review</b><br><span class="small">Oldest 2 days</span></span><a class="btn btn-sec btn-s" href="#">Review</a></li></ul></section>
<section class="section" aria-labelledby="fx"><div class="sh2"><h2 id="fx" class="h2">Fixtures</h2>{tz()}</div><ul class="rows panel" style="padding:0 4px">
<li class="schedrow"><span class="when">Now</span><span class="pair">{crest('NKN',22)}<b>NKN</b><span class="score-m" style="font-size:20px">2–1</span><b>ATL</b>{crest('ATL',22)}</span><span class="small grow">Arab Clan Cup QF2 · game 4 of 5 · every game is played</span>{IN_PROG}</li>
<li class="schedrow"><span class="when">Wed</span><span class="pair"><b>NKN</b><span class="small">v</span><b>Winner QF3</b></span><span class="small grow">Semi-final · only if NKN win QF2</span>{st('scheduled')}</li>
<li class="schedrow"><span class="when">Sun</span><span class="pair">{crest('NKN',22)}<b>NKN</b><span class="small">v</span><b>CDR</b>{crest('CDR',22)}</span><span class="small grow">Levant Clan League · round 7</span>{st('scheduled')}</li></ul></section>
<section class="section" aria-labelledby="ro"><div class="sh2"><h2 id="ro" class="h2">Roster status</h2><span class="small">Membership and roster eligibility are separate</span></div><div class="panel" style="overflow-x:auto"><table class="t"><thead><tr><th>Player</th><th class="hide-s">Role</th><th class="n">Rating</th><th>Game ID</th></tr></thead><tbody>{rows}</tbody></table></div></section></div>
<aside class="section" style="gap:24px"><section class="section" aria-labelledby="cs"><h2 id="cs" class="h2">Competitive status</h2><dl class="kv" style="background:var(--s1);padding:16px;border-radius:14px"><dt>Arab Clan Cup</dt><dd>QF2 · group B winners</dd><dt>Levant League</dt><dd>2nd of 8 · 14 pts</dd><dt>Clan rating</dt><dd class="num">2 140 · #3 · +18 this month</dd></dl></section>
<section class="section" aria-labelledby="tr"><h2 id="tr" class="h2">Trophies</h2><div class="cabinet"><div class="plaque">{icon('trophy')}<b>Delta Clan Cup</b><span class="small">Champions 2026</span></div><div class="plaque silver">{icon('medal')}<b>Egypt Clan League S3</b><span class="small">Runners-up</span></div></div></section></aside></div>{demo()}</div>"""
    return shell("Clan", body, "Community")


def player():
    hist = [("W", "Gulf Masters R32", "Rami_Fx 3–1 Mazen.F", "confirmed"), ("W", "Arab Clan Cup · group B", "Rami_Fx 2–0 Tamer.Q", "confirmed"), ("L", "Weekend Open #11 QF", "Rami_Fx 1–2 Youssef.Z", "confirmed"), ("W", "Arab Clan Cup · group B", "Rami_Fx 4–2 Ilyas_Pro", "decided")]
    rows = "".join(f'<li class="schedrow"><span class="form"><b class="{"w" if r=="W" else "l"}">{r}</b></span><span class="grow"><b>{s}</b><br><span class="small">{c}</span></span>{st(k)}</li>' for r, c, s, k in hist)
    body = f"""<div class="board profile" style="--h1:#1f5fbf;--a1:#f2c230"><span class="band h"></span><span class="band a" style="opacity:.25"></span>
<div class="side2" style="grid-column:1 / 3"><span class="avatar l" style="width:84px;height:84px">R</span><div style="min-width:0"><div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap">{chip('ok','Game ID verified','shield-check')}{chip('mute','Egypt')}</div><div class="nm2" style="font-size:44px">Rami_Fx</div><div class="meta2">{crest('NKN',16)} <bdi>فرسان النيل</bdi> · member since 2025</div></div></div>
<div class="side2 a"><span class="plate"><b>1688</b><span>Rating · #14</span></span></div></div>
<div class="wrap page" style="gap:32px"><div class="statrow"><span><b class="num">75%</b><span class="small">win rate, 24 rated matches</span></span><span><b class="num">58</b><span class="small">goals this season</span></span><span><b class="num">3</b><span class="small">finals reached</span></span><span><span class="form" style="margin-top:6px"><b class="w">W</b><b class="w">W</b><b class="l">L</b><b class="w">W</b><b class="d">D</b></span><span class="small" style="display:block">recent form</span></span>
<span style="margin-left:auto;display:flex;gap:8px"><button class="btn btn-sec" type="button">{icon('user-plus')}Follow</button><a class="btn btn-sec" href="messages.html">{icon('message-circle')}Message</a></span></div>
<div class="grid g-main" style="align-items:start"><div class="section" style="gap:28px"><section class="section" aria-labelledby="ac"><h2 id="ac" class="h2">Trophy cabinet</h2><div class="cabinet">
<div class="plaque">{icon('trophy')}<b>Delta Clan Cup</b><span class="small">Champion with NKN · 2026</span></div><div class="plaque silver">{icon('medal')}<b>Weekend Open #9</b><span class="small">Runner-up</span></div><div class="plaque bronze">{icon('award')}<b>Gulf Masters 2025</b><span class="small">Semi-final</span></div><div class="plaque" style="--metal:var(--act)">{icon('shield-check')}<b>Clean record</b><span class="small">30 matches, no upheld case against</span></div></div></section>
<section class="section" aria-labelledby="mh"><div class="sh2"><h2 id="mh" class="h2">Competitive history</h2><a href="#">All 24</a></div><ul class="rows panel" style="padding:0 4px">{rows}</ul></section></div>
<aside class="section" style="gap:20px"><section class="section" aria-labelledby="cr"><h2 id="cr" class="h2">Career</h2><dl class="kv" style="background:var(--s1);padding:16px;border-radius:14px"><dt>Clans</dt><dd><bdi>فرسان النيل</bdi> (2025–) · Cairo Eagles (2024–25)</dd><dt>Best rating</dt><dd class="num">1702 · Oct 2026</dd><dt>Plays</dt><dd>Evenings, Cairo time</dd></dl></section>
<p class="small">Others see your name, clan, rating, results, trophies and whether your Game ID is verified. Your Game ID number, email and any evidence stay private.</p></aside></div>{demo()}</div>"""
    return shell("Player", body, "Community")


CONV = [("Global", "hash", "Public · moderated", "globe", 0, True), ("Match talk", "hash", "Public · moderated", "globe", 12, False), ("Arab Clan Cup", "trophy", "Competition · registered clans", "users", 3, False),
        ("فرسان النيل", "shield", "Clan · members only", "lock", 5, False), ("QF2 · game 4", "swords", "Match · 2 players + referee", "lock", 2, False), ("Case A-121", "gavel", "Case · 2 players + referee", "lock", 0, False)]


def community():
    cl = "".join(f'<li><a class="conv" href="#"{" aria-current=page" if cur else ""}><span class="avatar">{icon(ic,"i i-s")}</span><span class="tx"><b dir="auto">{n}</b><span class="ptag">{icon(pi)}{d}</span></span>{f"<span class=unread>{u}</span>" if u else ""}</a></li>' for n, ic, d, pi, u, cur in CONV)
    msgs = (msg("Faisal_7", "Who's watching QF1? Pharaohs look sharp tonight", "23:40", av="F7") + msg("Youssef.Z", "مين هيكسب الليلة؟ فرسان النيل ولا أسود الأطلس؟", "23:41", av="YZ")
            + msg("Kenji_JP", "Watching from Osaka 👋 first time here", "23:41", av="KJ") + ev("", "eye-off", "A message was hidden by a moderator")
            + msg("Mona.Cast", "We're live on QF1, game 4 just kicked off", "23:42", "Caster", av="MC"))
    body = f"""<div class="wrap page" style="gap:16px"><header style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><h1 class="h1">Community</h1><div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-sec" href="discover.html">{icon('user-round-search')}Find players and clans</a><a class="btn btn-sec desk-only" href="messages.html">{icon('message-circle')}Messages <span class="unread">2</span></a></div></header>
<div class="grid g-side"><aside class="panel desk-only" aria-label="Conversations"><div class="ph"><h2 class="h3">Conversations</h2></div><ul class="convlist">{cl}</ul><div class="pb"><p class="small">Each conversation shows who can read it. Staff only read private conversations they're assigned to.</p></div></aside>
<section class="panel thread" aria-labelledby="gc"><div class="ph"><div><h2 id="gc" class="h2">Global</h2><span class="small">2,184 online · slow mode 10 s · any language</span></div><div style="display:flex;gap:4px"><button class="iconbtn" type="button" aria-label="Channel rules">{icon('shield')}</button></div></div>
<ol class="msgs" aria-live="polite" aria-label="Messages">{msgs}</ol>
<div class="msgmenu" role="menu" aria-label="Message actions"><button role="menuitem" type="button">{icon('reply')}Reply</button><button role="menuitem" type="button">{icon('flag')}Report</button><button role="menuitem" type="button">{icon('ban')}Block Kenji_JP</button></div>{composer('Message #global')}</section></div>{demo()}</div>"""
    return shell("Community", body, "Community")


def messages():
    convs = [("Karim_10", "Good luck tonight, take your time", 0, ""), ("Omar.Ref", "Referee · case A-121", 0, "lock"), ("Delta Cups", "Organizer · Weekend Open check-in", 0, "")]
    cl = "".join(f'<li><a class="conv" href="#"><span class="avatar">{n[:2]}</span><span class="tx"><b class="trunc" dir="auto">{n}</b><span class="trunc" dir="auto">{l}</span></span>{icon(lk,"i i-s") if lk else ""}</a></li>' for n, l, u, lk in convs)
    body = f"""<div class="wrap page" style="gap:16px"><h1 class="h1 desk-only">Messages</h1><div class="grid g-side">
<aside class="panel" aria-label="Conversations"><div class="ph"><h2 class="h3">Requests <span class="unread">1</span></h2></div><ul class="convlist"><li><a class="conv" href="#" aria-current="page"><span class="avatar">KJ</span><span class="tx"><b>Kenji_JP</b><span>Wants to message you</span></span></a></li></ul><div class="ph" style="border-top:1px solid var(--line)"><h2 class="h3">Conversations</h2></div><ul class="convlist">{cl}</ul></aside>
<section class="panel thread" aria-labelledby="dm"><div class="ph"><div style="display:flex;gap:10px;align-items:center"><span class="avatar">KJ</span><div><h2 id="dm" class="h3">Kenji_JP</h2><span class="small">Not in your clans or matches · joined this week</span></div></div></div>
<ol class="msgs" aria-label="Messages">{msg('Kenji_JP', 'Hi! Saw your game in the group stage. Want to scrim some time?', '23:44', av='KJ')}</ol>
<div class="pb section" style="border-top:1px solid var(--line)"><p class="small">{icon('shield','i i-s')} Kenji can't see whether you've read this. If you accept, you can both message freely. You can block or report at any time.</p>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-pri" type="button">Accept</button><button class="btn btn-sec" type="button">Decline</button><button class="btn btn-ghost" type="button">{icon('ban')}Block</button><button class="btn btn-ghost" type="button">{icon('flag')}Report</button></div></div></section></div>{demo()}</div>"""
    return shell("Messages", body, "Community")


def discover():
    clans = [("MGR", "Recruiting 2 · rating 1600+ · Arabic, French", "Semi-finalists, Arab Clan Cup"), ("GLF", "Recruiting 1 · evenings GMT+3", "Gulf Masters runners-up"), ("CDR", "Tryouts Sat", "Levant League leaders")]
    cr = "".join(f'<li class="obl">{crest(c,40)}<span class="grow"><b>{cname(c)}</b><br><span class="small">{a}</span><br><span class="small">{b}</span></span><a class="btn btn-sec btn-s" href="clan.html">View</a></li>' for c, a, b in clans)
    pl = [("Kenji_JP", "Japan · 1590 · free agent", "Plays evenings JST"), ("Amira.TN", "Tunisia · 1655 · free agent", "Defensive midfield main"), ("Leo_BR", "Brazil · 1702 · in Gulf Tide", "Open to scrims")]
    pr = "".join(f'<li class="obl"><span class="avatar">{n[:1]}</span><span class="grow"><b>{n}</b><br><span class="small">{a}</span><br><span class="small">{b}</span></span><button class="btn btn-sec btn-s" type="button">Follow</button></li>' for n, a, b in pl)
    body = f"""<div class="wrap page"><header class="section"><h1 class="h1">Find players and clans</h1><p class="small">Filter by region, language, rating and when people play.</p></header>
<div style="display:flex;gap:8px;flex-wrap:wrap"><select class="input" style="width:auto" aria-label="Region"><option>Any region</option></select><select class="input" style="width:auto" aria-label="Language"><option>Any language</option></select><select class="input" style="width:auto" aria-label="Rating"><option>Any rating</option></select></div>
<div class="grid g-2" style="align-items:start"><section class="section" aria-labelledby="rc"><h2 id="rc" class="h2">Clans recruiting</h2><ul class="rows panel" style="padding:0 4px">{cr}</ul></section>
<section class="section" aria-labelledby="fa"><h2 id="fa" class="h2">Players</h2><ul class="rows panel" style="padding:0 4px">{pr}</ul></section></div>{demo()}</div>"""
    return shell("Discover", body, "Community")


def notifications():
    groups = [("Needs action", [("gavel", "bad", "Case A-121: add your evidence", "By 22:40 tomorrow · Gulf Masters R16", "Open case"), ("log-in", "act", "Check-in is open: Gulf Masters R16", "Closes 22:55 · game 1 v Saud_GK", "Check in")]),
              ("Today", [("circle-check", "ok", "Game 3 confirmed: Ziad_Goals 2–0 Anass_99", "QF2 · 23:28", None), ("tv", "live", "QF1 is on air", "Arab Clan Cup · 1,240 watching", "Watch")])]
    out = ""
    for g, items in groups:
        li = "".join(f'<li class="obl"><span class="chip c-{k}" style="padding:6px">{icon(i)}</span><span class="grow"><b>{tt}</b><br><span class="small">{d}</span></span>{f"<a class=\'btn btn-sec btn-s\' href=#>{a}</a>" if a else ""}</li>' for i, k, tt, d, a in items)
        out += f'<section class="section"><h2 class="h3">{g}</h2><ul class="rows panel" style="padding:0 4px">{li}</ul></section>'
    body = f"""<div class="wrap page" style="max-width:760px"><header style="display:flex;justify-content:space-between;align-items:center"><h1 class="h1">Notifications</h1><a class="btn btn-ghost btn-s" href="#">{icon('settings')}Settings</a></header>
<section class="actionbox" aria-labelledby="pa"><div class="statehead"><h2 id="pa">Get match alerts on this phone</h2>{chip('warn','Alerts off','bell-off')}</div>
<p>You registered for 2 competitions. Turn on alerts to hear when check-in opens, when your opponent reports and when a referee replies. Room codes and private messages are never shown in alerts.</p>
<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-act" type="button">{icon('bell-ring')}Turn on alerts</button><a class="btn btn-sec" href="install.html">On iPhone? Install first</a></div>
<p class="small">Critical alerts also come by email. A missed alert never counts against you: every deadline is visible in the match room.</p></section>{out}{demo()}</div>"""
    return shell("Notifications", body, None)


def install():
    body = f"""<div class="wrap page" style="max-width:820px;gap:28px"><header class="section"><h1 class="h1">Install the app</h1><p class="small">It's the same platform, opened from your home screen, with match alerts. No app store, nothing to pay.</p></header>
<div class="seg" role="tablist" aria-label="Your phone"><button role="tab" aria-selected="true">iPhone</button><button role="tab" aria-selected="false">Android</button></div>
<section class="panel"><div class="pb section"><ol class="steps">
<li><span><b>Open this page in Safari</b><br><span class="small">Other iPhone browsers can't install web apps.</span></span></li>
<li><span><b>Tap Share {icon('share','i i-s')}, then "Add to Home Screen"</b><br><span class="small">Scroll the share menu if you don't see it.</span></span></li>
<li><span><b>Open the app from your home screen</b><br><span class="small">Alerts only work from the installed app on iPhone.</span></span></li>
<li><span><b>Tap "Turn on alerts" and allow</b><br><span class="small">We ask only when you tap. You can change it in Settings.</span></span></li></ol></div></section>
<section class="grid g-2"><div class="roomcode"><div><b>Already installed?</b><br><span class="small">This guide hides itself when you open the app from the home screen.</span></div></div><div class="roomcode"><div><b>Alerts status</b><br><span class="small">On this phone: off</span></div>{chip('warn','Off','bell-off')}</div></section>{demo()}</div>"""
    return shell("Install", body, None)


def states():
    body = f"""<div class="wrap page"><header class="section"><h1 class="h1">Connection, loading and empty states</h1><p class="small">How every screen behaves on slow, lost or restored connections, and when there's nothing to show.</p></header>
<div class="grid g-2" style="align-items:start">
<section class="section"><h2 class="h3">Offline</h2><div class="netbar off" role="status">{icon('wifi-off')}<span>Offline. Showing what you last saw at {t('23:02','21:02')}. Actions wait until you reconnect.</span></div></section>
<section class="section"><h2 class="h3">Reconnecting</h2><div class="netbar re" role="status">{icon('refresh-cw')}<span>Reconnecting… messages and match updates will catch up.</span></div></section>
<section class="section"><h2 class="h3">Slow connection</h2><div class="upl"><div class="row"><span>{icon('signal-low','i i-s')} Slow connection: images load on tap; on the Watch page, choose "Scores only" to skip video</span></div></div></section>
<section class="section"><h2 class="h3">Back online</h2><div class="netbar re" role="status" style="background:var(--ok-2);color:var(--ok)">{icon('check')}<span>Back online. Your report was sent at {t('23:05','21:05')}.</span></div></section>
<section class="section"><h2 class="h3">Deep link after sign-in</h2><div class="notice">{icon('log-in')}<span>You were signed out. Sign in and you'll go straight back to <b>QF2 · game 4</b>.</span></div></section>
<section class="section"><h2 class="h3">Loading</h2><div class="panel pb section" aria-busy="true"><div class="skeleton" style="height:22px;width:60%"></div><div class="skeleton" style="height:56px"></div><div class="skeleton" style="height:56px"></div></div></section>
<section class="section"><h2 class="h3">Empty: no matches</h2><div class="empty panel"><span class="emic">{icon('calendar-search')}</span><b>No matches on your schedule</b><span class="small">Weekend Open #12 has 41 places left.</span><a class="btn btn-pri btn-s" href="competitions.html">Find a competition</a></div></section>
<section class="section"><h2 class="h3">Empty: no clan</h2><div class="empty panel"><span class="emic">{icon('shield')}</span><b>You're not in a clan</b><span class="small">18 clans are recruiting players at your rating.</span><a class="btn btn-pri btn-s" href="discover.html">See clans recruiting</a></div></section>
<section class="section"><h2 class="h3">Error</h2><div class="notice bad">{icon('circle-alert')}<span><b>Couldn't load the bracket.</b> The server didn't answer. <a href="#" style="text-decoration:underline">Try again</a></span></div></section>
<section class="section"><h2 class="h3">Nothing on air</h2><div class="empty panel"><span class="emic">{icon('tv')}</span><b>Nothing on air right now</b><span class="small">Next broadcast: QF3, today 00:15.</span><button class="btn btn-sec btn-s" type="button">{icon('bell')}Remind me</button></div></section>
</div>{demo()}</div>"""
    return shell("States", body, None)


def organizer():
    body = f"""<div class="wrap page"><header style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap"><div><div style="display:flex;gap:6px;margin-bottom:6px">{chip('act','Verified organizer','badge-check')}</div><h1 class="h1">Delta Cups</h1><p class="small">Weekend Open #12 · round 1 in progress · {tz()}</p></div><a class="btn btn-pri" href="#">{icon('plus')}New competition</a></header>
<section class="section" aria-labelledby="pr"><div class="sh2"><h2 id="pr" class="h2">Problems now</h2><span class="small">Sorted by what blocks the round</span></div><ul class="rows panel" style="padding:0 4px">
<li class="obl">{icon('gavel')}<span class="grow"><b>2 cases have no referee</b><br><span class="small">Oldest 38 min · round 2 can't be drawn until they're decided</span></span>{chip('bad','Blocking','octagon-alert')}<a class="btn btn-sec btn-s" href="#">Assign</a></li>
<li class="obl">{icon('calendar-x')}<span class="grow"><b>Tamer.Q v Nader.S: nobody checked in</b><br><span class="small">Started 6 min ago · no-show reports open a case</span></span>{chip('warn','Late','timer')}<a class="btn btn-sec btn-s" href="#">Message both</a></li>
<li class="obl">{icon('hourglass')}<span class="grow"><b>5 matches waiting for one report</b><br><span class="small">Deadlines between 23:40 and 00:10 · reminders sent</span></span><a class="btn btn-sec btn-s" href="#">See list</a></li></ul></section>
<div class="grid g-3"><section class="panel pb"><p class="label">Round 1</p><p class="score-l">41 / 64</p><p class="small">matches final</p><div class="meter" style="margin-top:8px"><i style="width:64%"></i></div></section>
<section class="panel pb"><p class="label">Cases</p><p class="score-l">4</p><p class="small">2 unassigned · 2 with Omar.Ref</p></section><section class="panel pb"><p class="label">Registrations</p><p class="score-l">87 / 128</p><p class="small">12 to check</p></section></div>
<p class="small">Organizer tools never include platform administration, and you can't decide cases involving your own clan.</p>{demo()}</div>"""
    return shell("Organizer", body, "Compete")
