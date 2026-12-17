"""Broadcasting: Watch home, live viewing, control room, full-screen graphics."""
from kit import IN_PROG, chip, crest, demo, icon, shell, st, t, tz
from pages_2 import composer, ev, msg


def player_frame(caption="QF1 · Pharaohs FC v Desert Hawks", ingame=True):
    ig = ('<span class="ingame"><b>Game 4</b> 1–0 <em>63\'</em><i>Unofficial, set by the broadcast team</i></span>' if ingame else "")
    return f"""<div class="video" role="img" aria-label="Live video: {caption}"><div class="pitch"></div>
<div class="bugpos"><div class="scorebug cut"><span>{crest('PHR',20)}PHR</span><span class="sc">2 – 1</span><span>DSH{crest('DSH',20)}</span><span class="st">G4 of 5</span></div>{ig}</div>
<div class="vctl"><button class="iconbtn" type="button" aria-label="Pause">{icon('pause')}</button><button class="iconbtn" type="button" aria-label="Mute">{icon('volume-2')}</button>{st('onair')}<span class="small vmeta" style="color:#fff">3-minute delay</span><span style="flex:1"></span><span class="small vmeta" style="color:#fff">1,240 watching</span><button class="iconbtn" type="button" aria-label="Quality: auto">{icon('settings-2')}</button><button class="iconbtn" type="button" aria-label="Full screen">{icon('maximize')}</button></div></div>"""


SCHED = [("starting", "PHR", "DSH", "QF1", "On air now", "Adel & Mona"), ("soon", "CDR", "SHM", "QF3", "Starts 00:15", "Adel"),
         ("later", "GLF", "MGR", "SF1", "Wed 22:00", "To be announced")]


def watch():
    sched = "".join(f"""<li class="schedrow"><span class="when">{w}</span><span class="pair">{crest(h,22)}<b>{h}</b><span class="small">v</span><b>{a}</b>{crest(a,22)}</span><span class="small grow">Arab Clan Cup · {r} · {c}</span>
{st('onair') if k=='starting' else f'<button class="btn btn-sec btn-s" type="button">{icon("bell")}Remind me</button>'}</li>""" for k, h, a, r, w, c in SCHED)
    reps = [("Weekend Open #11 final", "Youssef.Z v Faisal_7", "1:12:40", "MGR", "GLF"), ("Arab Clan Cup group B", "Nile Knights v Cedars", "2:04:10", "NKN", "CDR"), ("Gulf Masters R32 highlights", "Top 5 goals", "6:20", "GLF", "PHR")]
    rp = "".join(f'<a class="replay" href="#"><div class="thumb" style="--cc1:{"#1f5fbf"};"><span class="dur">{d}</span>{crest(c1,30)}{crest(c2,30)}</div><b>{n}</b><span class="small">{s}</span></a>' for n, s, d, c1, c2 in reps)
    body = f"""<div class="wrap page" style="gap:40px">
<section class="grid g-main" style="align-items:start" aria-labelledby="fl"><div class="section" style="gap:14px">{player_frame()}
<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-end"><div><p class="label">Featured · Arab Clan Cup quarter-final</p><h1 id="fl" class="h1">Pharaohs FC v Desert Hawks</h1></div><a class="btn btn-pri" href="live.html">{icon('play')}Watch with chat</a></div></div>
<aside class="section" style="gap:14px"><h2 class="h2">On the mic</h2><ul class="rows"><li class="caster"><span class="avatar">AD</span><span><b>Adel</b><br><span class="small">Play-by-play</span></span></li><li class="caster"><span class="avatar">MO</span><span><b>Mona.Cast</b><br><span class="small">Analyst</span></span></li></ul>
<div class="bscreen" style="aspect-ratio:16/10;--cc1:#0f7c8c;--cc2:#3b1d5e"><span class="frame-tag">Next on air</span><span class="big" style="font-size:30px">Cedars United v <bdi>صقور الشام</bdi></span><span class="cd" style="color:#fff">00<small>h</small>42<small>m</small></span><span class="note">QF3 · starts 00:15 your time</span></div></aside></section>
<section class="section" aria-labelledby="sc"><div class="sh2"><h2 id="sc" class="h2">Broadcast schedule</h2>{tz()}</div><ul class="rows panel" style="padding:0 6px">{sched}</ul>
<p class="small">Only matches the platform selects are broadcast. Every other match is still followable from its competition page.</p></section>
<section class="section" aria-labelledby="fe"><div class="sh2"><h2 id="fe" class="h2">Featured events</h2><a href="competitions.html">All competitions</a></div><div class="grid g-3">
<a class="cover card" href="tournament.html" style="--cc1:#8a1c24;--cc2:#1d1a18"><div class="cv-in"><div style="display:flex;gap:6px">{chip('gold','Official','badge-check')}{st('onair')}</div><div><div class="cv-t">Arab Clan Cup</div><div class="cv-s">Season 1 · quarter-finals tonight</div></div></div></a>
<a class="cover card" href="#" style="--cc1:#0f5b66;--cc2:#10221f"><div class="cv-in"><div>{chip('gold','Official','badge-check')}</div><div><div class="cv-t">Gulf Masters</div><div class="cv-s">Round of 16 · not broadcast</div></div></div></a>
<a class="cover card" href="#" style="--cc1:#3c4a12;--cc2:#141a0b"><div class="cv-in"><div>{chip('act','Verified organizer','badge-check')}</div><div><div class="cv-t">Weekend Open #12</div><div class="cv-s">Final broadcast Sat 22:00</div></div></div></a></div></section>
<section class="section" aria-labelledby="ra"><div class="sh2"><h2 id="ra" class="h2">Replays</h2><a href="#">Archive</a></div><div class="grid g-3">{rp}</div></section>
<section class="section" aria-labelledby="ip"><div class="sh2"><h2 id="ip" class="h2">In progress, not broadcast</h2><span class="small">Scores update when games are confirmed</span></div>
<ul class="rows panel" style="padding:0 6px"><li class="schedrow"><span class="when">23:00</span><span class="pair">{crest('NKN',22)}<b>NKN</b><span class="score-m" style="font-size:20px">2–1</span><b>ATL</b>{crest('ATL',22)}</span><span class="small grow">QF2 · games won so far · not final</span>{IN_PROG}</li></ul></section>
{demo()}</div>"""
    return shell("Watch", body, "Watch")


def live():
    chat = (msg("Mona.Cast", "Hany.P with the opener in game 4!", "23:40", "Caster", av="MC") + msg("Faisal_7", "what a finish 🔥", "23:40", av="F7")
            + msg("Youssef.Z", "هاني ده مش طبيعي", "23:41", av="YZ") + ev("gold", "shield", "Slow mode 10 s · 2 moderators here"))
    body = f"""<div class="wrap page" style="gap:18px"><div class="grid g-main" style="align-items:start"><div class="section" style="gap:14px">{player_frame()}
<div class="notice">{icon('info')}<span>The small in-game score is typed by the broadcast team and can lag. The fixture score (2–1 in games) is official: it only changes when a game is confirmed in the match room.</span></div>
<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center"><div><h1 class="h2" style="font-size:30px">QF1 · Pharaohs FC v Desert Hawks</h1><p class="small">Arab Clan Cup · Adel &amp; Mona.Cast · selected for broadcast by the platform</p></div>
<div class="seg" role="radiogroup" aria-label="Data use"><button role="radio" aria-checked="true" aria-selected="true">Video</button><button role="radio" aria-checked="false">Scores only, no video</button></div></div>
<section class="section" aria-labelledby="gm"><h2 id="gm" class="h2">Fixture</h2><ol class="games panel">
<li class="game"><span class="gn">1</span><span class="p">Ahmed.Ph</span><span class="gs">2–0</span><span class="p r">Fahad.DH</span><span class="gst">{st('confirmed')}</span></li>
<li class="game"><span class="gn">2</span><span class="p">Mido_10</span><span class="gs">1–3</span><span class="p r">Saleh_7</span><span class="gst">{st('confirmed')}</span></li>
<li class="game"><span class="gn">3</span><span class="p">Kareem.P</span><span class="gs">2–1</span><span class="p r">Rakan.D</span><span class="gst">{st('decided')}</span></li>
<li class="game"><span class="gn">4</span><span class="p">Hany.P</span><span class="gs"><span class="prov">Playing</span></span><span class="p r">Turki.D</span><span class="gst">{st('onair')}</span></li>
<li class="game"><span class="gn">5</span><span class="p">Ola.P</span><span class="gs">–</span><span class="p r">Nawaf.D</span><span class="gst">{st('scheduled')}</span></li></ol></section></div>
<aside class="panel thread" aria-labelledby="sc" style="position:sticky;top:76px"><div class="ph"><h2 id="sc" class="h2">Live chat</h2><span class="ptag">{icon('globe')}Public · moderated</span></div><ol class="msgs" aria-live="polite" aria-label="Messages">{chat}</ol>{composer('Chat about the match')}</aside></div>{demo()}</div>"""
    return shell("Live", body, "Watch")


def control_room():
    q = [("QF1", "PHR", "DSH", "Program", "onair"), ("QF3", "CDR", "SHM", "Ready · 00:15", "scheduled")]
    ql = "".join(f'<li><span class="grow"><b>{a} · {h} v {aw}</b><br><span class="small">Authorized by the owner · {s}</span></span>{st(k)}<button class="btn btn-sec btn-s" type="button"{" disabled" if k=="onair" else ""}>{icon("arrow-right-left")}Switch to</button></li>' for a, h, aw, s, k in q)
    body = f"""<div class="wrap page" style="gap:20px"><header style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap"><div><p class="label">Broadcast control room · operator Mona.Cast</p><h1 class="h1" style="font-size:38px">QF1 · Pharaohs FC v Desert Hawks</h1></div>
<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">{st('onair')}<span class="small num">01:42:18 · YouTube Live (free) · 3-min delay</span><button class="btn btn-danger" type="button">{icon('square')}End broadcast</button></div></header>
<div class="grid g-2" style="gap:14px"><div><p class="label" style="margin-bottom:6px">Preview</p><div class="bscreen" style="--cc1:#8a1c24;--cc2:#1d1a18"><span class="frame-tag">Intermission</span><span class="big">Back after game 4</span><span class="note">Fixture 2–1 · official</span></div></div><div><p class="label" style="margin-bottom:6px">Program · on air</p>{player_frame()}</div></div>
<div class="grid g-3" style="align-items:start">
<section class="panel" aria-labelledby="gx"><div class="ph"><h2 id="gx" class="h2">Graphics</h2></div><div class="pb section">
<div class="grid g-2" style="gap:8px"><button class="btn btn-sec" type="button">Starting soon</button><button class="btn btn-sec" type="button">Intermission</button><button class="btn btn-sec" type="button">Technical difficulties</button><button class="btn btn-sec" type="button">Final result</button></div>
<label class="check"><input type="checkbox" checked> Scorebug</label><label class="check"><input type="checkbox" checked> Casters lower third</label></div></section>
<section class="panel" aria-labelledby="sx"><div class="ph"><h2 id="sx" class="h2">Scores on screen</h2></div><div class="pb section">
<div class="roomcode"><div><span class="small">Fixture score · official</span><br><span class="score-m">2–1</span></div>{chip('mute','Read-only','lock')}</div>
<p class="small">Comes from confirmed and referee-decided games in the match room. You can't change it here.</p>
<div class="roomcode" style="box-shadow:inset 0 0 0 1px var(--warn)"><div><span class="small">In-game score · unofficial</span><br><span class="score-m">1–0 · 63\'</span></div><div style="display:flex;gap:4px"><button class="btn btn-sec btn-s" type="button" aria-label="Home goal">+H</button><button class="btn btn-sec btn-s" type="button" aria-label="Away goal">+A</button></div></div>
<p class="small">Typed by you, labelled "unofficial" on screen, cleared when the game ends. It never feeds results.</p></div></section>
<section class="panel" aria-labelledby="hl"><div class="ph"><h2 id="hl" class="h2">Health</h2>{chip('ok','Healthy','activity')}</div><div class="pb"><dl class="kv"><dt>Ingest</dt><dd class="num">6.0 Mbps · stable</dd><dt>Dropped frames</dt><dd class="num">0.1%</dd><dt>Source</dt><dd>Spectator phone (Hany.P)</dd><dt>Provider</dt><dd>YouTube reports live</dd><dt>Viewers</dt><dd class="num">1,240</dd></dl></div></section></div>
<section class="panel" aria-labelledby="qq"><div class="ph"><h2 id="qq" class="h2">Authorized matches</h2><a href="#">Request a match</a></div><ul class="list">{ql}</ul><div class="pb"><p class="small">Only the owner adds matches here. "Request a match" asks the owner; it doesn't put anything on air.</p></div></section>{demo()}</div>"""
    return shell("Control room", body, "Watch")


def graphics():
    def fr(tag, inner, c1="#8a1c24", c2="#1d1a18"):
        return f'<div class="bscreen" style="--cc1:{c1};--cc2:{c2}"><span class="frame-tag">{tag}</span>{inner}</div>'
    body = f"""<div class="wrap page"><header class="section"><h1 class="h1">Broadcast graphics</h1><p class="small">Full-screen frames the operator can put on air. Official scores come from the match room; anything typed by the operator is marked unofficial.</p></header>
<div class="grid g-2">
{fr('Starting soon', f'<span class="small" style="color:#fff">Arab Clan Cup · Quarter-final 3</span><span class="big">Cedars United v <bdi>صقور الشام</bdi></span><span class="cd" style="color:#fff;font-size:44px">04<small>m</small>59<small>s</small></span><span class="note">Kick-off 00:15 Cairo · 22:15 UTC</span>', '#1b7f4e', '#3b1d5e')}
{fr('Intermission', '<span class="big">Back after game 4</span><span class="note">Pharaohs FC 2–1 Desert Hawks · games · official</span>')}
{fr('Technical difficulties', f'{icon("monitor-off","i")}<span class="big" style="font-size:44px">We\'ll be right back</span><span class="note">The match continues. Results are only affected by the match room, not the stream.</span>', '#3a3f48', '#16191e')}
{fr('Final result', f'<span class="small" style="color:#fff">Quarter-final 1 · final, all 5 games confirmed</span><span style="display:flex;gap:24px;align-items:center">{crest("PHR",56)}<span class="big" style="font-size:88px">3–2</span>{crest("DSH",56)}</span><span class="note">Pharaohs FC advance to the semi-final</span>', '#c8962a', '#1a1a1a')}
</div>
<div class="notice">{icon('info')}<span>The final-result frame can only be shown once the fixture is final in the match room. Until then the button stays disabled with "Fixture not final".</span></div>{demo()}</div>"""
    return shell("Broadcast graphics", body, "Watch")
