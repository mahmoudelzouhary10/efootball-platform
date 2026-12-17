"""Broadcasting: Watch home, live viewing, control room, full-screen graphics."""
from kit import IN_PROG, chip, crest, demo, icon, proto_panel, shell, st, t, tz
import json
from pages_2 import composer, ev, msg


def player_frame(caption="QF1 · Pharaohs FC v Desert Hawks", ingame=True):
    ig = ('<span class="ingame"><b>Game 4</b> 1–0 <em>63\'</em><i>Unofficial, set by the broadcast team</i></span>' if ingame else "")
    return f"""<div class="video" role="img" aria-label="Live video: {caption}"><div class="pitch"></div>
<div class="bugpos"><div class="scorebug cut"><span>{crest('PHR',20)}PHR</span><span class="sc" data-overlay>2 – 1</span><span>DSH{crest('DSH',20)}</span><span class="st">G4 of 5</span></div>{ig}</div>
<div class="vctl"><button class="iconbtn" type="button" aria-label="Pause">{icon('pause')}</button><button class="iconbtn" type="button" aria-label="Mute">{icon('volume-2')}</button>{st('onair')}<span class="small vmeta" style="color:#fff">3-minute delay</span><span style="flex:1"></span><span class="small vmeta" style="color:#fff">1,240 watching</span><button class="iconbtn" type="button" aria-label="Quality: auto">{icon('settings-2')}</button><button class="iconbtn" type="button" aria-label="Full screen">{icon('maximize')}</button></div></div>"""


SCHED = [("starting", "PHR", "DSH", "QF1", "On air now", "Adel & Mona"), ("soon", "CDR", "SHM", "QF3", "Starts " + t("2026-12-17T22:15Z"), "Adel"),
         ("later", "GLF", "MGR", "SF1", t("2026-12-23T20:00Z","day"), "To be announced")]


def watch():
    sched = "".join(f"""<li class="schedrow"><span class="when">{w}</span><span class="pair">{crest(h,22)}<b>{h}</b><span class="small">v</span><b>{a}</b>{crest(a,22)}</span><span class="small grow">Arab Clan Cup · {r} · {c}</span>
{st('onair') if k=='starting' else f'<button class="btn btn-sec btn-s" type="button">{icon("bell")}Remind me</button>'}</li>""" for k, h, a, r, w, c in SCHED)
    reps = [("Weekend Open #11 final", "Youssef.Z v Faisal_7", "1:12:40", "MGR", "GLF"), ("Arab Clan Cup group B", "Nile Knights v Cedars", "2:04:10", "NKN", "CDR"), ("Gulf Masters R32 highlights", "Top 5 goals", "6:20", "GLF", "PHR")]
    rp = "".join(f'<a class="replay" href="#"><div class="thumb" style="--cc1:{"#1f5fbf"};"><span class="dur">{d}</span>{crest(c1,30)}{crest(c2,30)}</div><b>{n}</b><span class="small">{s}</span></a>' for n, s, d, c1, c2 in reps)
    body = f"""<div class="wrap page" style="gap:40px">
<section class="grid g-main" style="align-items:start" aria-labelledby="fl"><div class="section" style="gap:14px">{player_frame()}
<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-end"><div><p class="label">Featured · Arab Clan Cup quarter-final</p><h1 id="fl" class="h1">Pharaohs FC v Desert Hawks</h1></div><a class="btn btn-pri" href="live.html">{icon('play')}Watch with chat</a></div></div>
<aside class="section" style="gap:14px"><h2 class="h2">On the mic</h2><ul class="rows"><li class="caster"><span class="avatar">AD</span><span><b>Adel</b><br><span class="small">Play-by-play</span></span></li><li class="caster"><span class="avatar">MO</span><span><b>Mona.Cast</b><br><span class="small">Analyst</span></span></li></ul>
<div class="bscreen" style="aspect-ratio:16/10;--cc1:#0f7c8c;--cc2:#3b1d5e"><span class="frame-tag">Next on air</span><span class="big" style="font-size:30px">Cedars United v <bdi>صقور الشام</bdi></span><span class="cd" style="color:#fff">00<small>h</small>42<small>m</small></span><span class="note">QF3 · starts {t("2026-12-17T22:15Z")} your time</span></div></aside></section>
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


DELAY_S = 180
# Official confirmations in QF1 (UTC instants). The public overlay shows only those older than the delay.
QF1_EVENTS = [("2026-12-17T20:22:00Z", "PHR"), ("2026-12-17T20:48:00Z", "DSH"), ("2026-12-17T21:16:00Z", "PHR"), ("2026-12-17T21:44:00Z", "PHR")]
OVERLAY_JS = """<script>(function(){const D=%d*1000,E=%s;
function at(now){let h=0,a=0;for(const [ts,w] of E){if(Date.parse(ts)<=Date.parse(now)-D){w==='PHR'?h++:a++}}return h+'–'+a}
window.__overlayAt=at;window.__latestAt=now=>{let h=0,a=0;for(const [ts,w] of E){if(Date.parse(ts)<=Date.parse(now)){w==='PHR'?h++:a++}}return h+'–'+a};
const now=new URLSearchParams(location.search).get('now')||'2026-12-17T21:45:00Z';
document.querySelectorAll('[data-overlay]').forEach(e=>e.textContent=at(now).replace('–',' – '));
const sp=document.getElementById('spoil');sp&&sp.addEventListener('change',()=>{document.getElementById('latest').hidden=!sp.checked})})()</script>""" % (DELAY_S, json.dumps(QF1_EVENTS))


def live():
    chat = (msg("Mona.Cast", "Hany.P with the opener in game 4!", "23:40", "Caster", av="MC") + msg("Faisal_7", "what a finish 🔥", "23:40", av="F7")
            + msg("Youssef.Z", "هاني ده مش طبيعي", "23:41", av="YZ") + ev("gold", "shield", "Slow mode 10 s · 2 moderators here"))
    body = f"""<div class="wrap page" style="gap:18px"><div class="grid g-main" style="align-items:start"><div class="section" style="gap:14px">{player_frame()}
<div class="notice">{icon('clock')}<span>The stream runs 3 minutes behind. The official fixture score on screen waits the same 3 minutes, so it never spoils what you're watching. The small in-game score is typed by the broadcast team and is unofficial.</span></div>
<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center"><div><h1 class="h2" style="font-size:30px">QF1 · Pharaohs FC v Desert Hawks</h1><p class="small">Arab Clan Cup · Adel &amp; Mona.Cast · authorized for broadcast by the platform owner</p></div>
<div class="seg" role="radiogroup" aria-label="Data use"><button role="radio" aria-checked="true" aria-selected="true">Video</button><button role="radio" aria-checked="false">Scores only, no video</button></div></div>
<section class="section" aria-labelledby="gm"><div class="sh2"><h2 id="gm" class="h2">Fixture, as of the stream</h2><label class="check"><input type="checkbox" id="spoil"> Show the latest results (may spoil the stream)</label></div><ol class="games panel">
<li class="game"><span class="gn">1</span><span class="p">Ahmed.Ph</span><span class="gs"><span class="conf">2–0</span></span><span class="p r">Fahad.DH</span><span class="gst">{st('confirmed')}</span></li>
<li class="game"><span class="gn">2</span><span class="p">Mido_10</span><span class="gs"><span class="conf">1–3</span></span><span class="p r">Saleh_7</span><span class="gst">{st('confirmed')}</span></li>
<li class="game"><span class="gn">3</span><span class="p">Kareem.P</span><span class="gs"><span class="dec">2–1</span></span><span class="p r">Rakan.D</span><span class="gst">{st('decided')}</span></li>
<li class="game"><span class="gn">4</span><span class="p">Hany.P</span><span class="gs"><span class="pend">Playing</span></span><span class="p r">Turki.D</span><span class="gst">{st('onair')}</span></li>
<li class="game"><span class="gn">5</span><span class="p">Ola.P</span><span class="gs">–</span><span class="p r">Nawaf.D</span><span class="gst">{st('scheduled')}</span></li></ol>
<p class="small" id="latest" hidden>Latest from the match room: game 4 confirmed 1–0 to Hany.P at {t('2026-12-17T21:44Z')}. Fixture 3–1 to Pharaohs FC.</p></section></div>
<aside class="panel thread" aria-labelledby="sc" style="position:sticky;top:76px"><div class="ph"><h2 id="sc" class="h2">Public broadcast chat</h2><span class="ptag">{icon('globe')}Anyone watching · moderated</span></div><ol class="msgs" aria-live="polite" aria-label="Messages">{chat}</ol>{composer('Chat about the match')}</aside></div>{demo()}</div>"""
    return shell("Live", body, "Watch", extra=OVERLAY_JS)


def cr_view(v):
    final_ok = v == "final-ready"
    q = {"operator": [("QF1", "PHR v DSH", "On air · program", "onair"), ("QF3", "CDR v SHM", f"Authorized · {t('2026-12-17T22:15Z')}", "scheduled")],
         "requested": [("QF1", "PHR v DSH", "On air · program", "onair"), ("QF3", "CDR v SHM", f"Authorized · {t('2026-12-17T22:15Z')}", "scheduled"), ("QF2", "NKN v ATL", "Requested by you · waiting for the owner · not published", "req")],
         "authorized": [("QF1", "PHR v DSH", "On air · program", "onair"), ("QF3", "CDR v SHM", f"Authorized · {t('2026-12-17T22:15Z')}", "scheduled"), ("QF2", "NKN v ATL", "Authorized by the owner just now", "scheduled")],
         "removed": [("QF1", "PHR v DSH", "On air · program", "onair")],
         "hidden": [("QF1", "PHR v DSH", "Hidden from the platform by the owner · stream still running at the provider", "hidden"), ("QF3", "CDR v SHM", f"Authorized · {t('2026-12-17T22:15Z')}", "scheduled")],
         "final-ready": [("QF1", "PHR v DSH", "On air · fixture final 3–2", "onair"), ("QF3", "CDR v SHM", f"Authorized · {t('2026-12-17T22:15Z')}", "scheduled")]}
    if v == "owner":
        return owner_desk()
    rows = ""
    for a, pair, s, k in q.get(v, q["operator"]):
        badge = {"onair": st("onair"), "scheduled": chip("mute", "Authorized", "check"), "req": st("waiting", "Request pending"), "hidden": chip("bad", "Hidden on platform", "eye-off")}[k]
        sw = "" if k in ("onair", "req", "hidden") else f'<button class="btn btn-sec btn-s" type="button">{icon("arrow-right-left")}Switch to</button>'
        rows += f'<li><span class="grow"><b>{a} · {pair}</b><br><span class="small">{s}</span></span>{badge}{sw}</li>'
    note = {"removed": f'<div class="notice">{icon("info")}<span>The owner removed the authorization for QF3. It left your queue; you can no longer switch to it.</span></div>',
            "requested": f'<div class="notice">{icon("info")}<span>Your request for QF2 went to the owner. A request never publishes anything; it cannot go on air until the owner authorizes it.</span></div>',
            "hidden": f'<div class="notice bad">{icon("eye-off")}<span>The owner hid QF1 from the platform while live. Viewers on the platform see "This broadcast is not available". The stream itself keeps running at the provider until it is ended there.</span></div>'}.get(v, "")
    fin = (f'<button class="btn btn-sec" type="button">Final result</button><span class="why">Fixture final in the match room: 3–2.</span>' if final_ok
           else '<button class="btn btn-sec" type="button" disabled aria-describedby="whyfin">Final result</button><span class="why" id="whyfin">Unavailable: QF1 is at game 4 of 5. It turns on when the match room marks the fixture final.</span>')
    return f"""<header style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap"><div><p class="label">Broadcast control room · operator Mona.Cast</p><h1 class="h1" style="font-size:38px">QF1 · Pharaohs FC v Desert Hawks</h1></div>
<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">{chip('bad','Hidden on platform','eye-off') if v=='hidden' else st('onair')}<span class="small num">01:42:18 · YouTube Live (free) · 3-minute delay</span></div></header>{note}
<div class="grid g-2" style="gap:14px"><div><p class="label" style="margin-bottom:6px">Preview</p><div class="bscreen" style="--cc1:#8a1c24;--cc2:#1d1a18"><span class="frame-tag">Intermission</span><span class="big">Back after game 4</span><span class="note">Fixture 2–1 · official</span></div></div><div><p class="label" style="margin-bottom:6px">Program · on air</p>{player_frame()}</div></div>
<div class="grid g-3" style="align-items:start">
<section class="panel" aria-labelledby="gx"><div class="ph"><h2 id="gx" class="h2">Graphics</h2></div><div class="pb section">
<div class="grid g-2" style="gap:8px"><button class="btn btn-sec" type="button">Starting soon</button><button class="btn btn-sec" type="button">Intermission</button><button class="btn btn-sec" type="button">Technical difficulties</button><div style="display:flex;flex-direction:column;gap:4px">{fin}</div></div>
<label class="check"><input type="checkbox" checked> Scorebug</label><label class="check"><input type="checkbox" checked> Casters lower third</label></div></section>
<section class="panel" aria-labelledby="sx"><div class="ph"><h2 id="sx" class="h2">Scores on screen</h2></div><div class="pb section">
<div class="roomcode"><div><span class="small">Fixture score · official</span><br><span class="score-m">{'3–2' if final_ok else '2–1'}</span></div>{chip('mute','Read-only','lock')}</div>
<p class="delaynote">{icon('clock','i i-s')}Official updates reach the public overlay after the same 3-minute delay as the stream.</p>
<div class="roomcode" style="box-shadow:inset 0 0 0 1px var(--warn)"><div><span class="small">In-game score · unofficial</span><br><span class="score-m">1–0 · 63\'</span></div><div style="display:flex;gap:4px"><button class="btn btn-sec btn-s" type="button" aria-label="Home goal">+H</button><button class="btn btn-sec btn-s" type="button" aria-label="Away goal">+A</button></div></div>
<p class="small">Typed by you, labelled "unofficial" on screen, cleared when the game ends. Stored apart from results; it never feeds the official tally.</p></div></section>
<section class="panel" aria-labelledby="hl"><div class="ph"><h2 id="hl" class="h2">Health</h2>{chip('ok','Healthy','activity')}</div><div class="pb"><dl class="kv"><dt>Ingest</dt><dd class="num">6.0 Mbps · stable</dd><dt>Dropped frames</dt><dd class="num">0.1%</dd><dt>Source</dt><dd>Caster capture (spectator source untested, O-106)</dd><dt>Provider</dt><dd>YouTube reports live</dd></dl></div></section></div>
<section class="panel" aria-labelledby="qq"><div class="ph"><h2 id="qq" class="h2">Owner-approved queue</h2><button class="btn btn-sec btn-s" type="button">{icon('send')}Request a match</button></div><ul class="list">{rows}</ul><div class="pb"><p class="small">You can switch only between matches in this queue. Only the owner adds or removes them.</p></div></section>"""


def owner_desk():
    cand = [("QF2", "NKN v ATL", f"In progress · {t('2026-12-17T21:00Z')}", "Requested by Mona.Cast"), ("QF4", "GLF v MGR", "Final · replay only", "")]
    cl = "".join(f'<li><span class="grow"><b>{a} · {pr}</b><br><span class="small">{s}{" · " + r if r else ""}</span></span><button class="btn btn-sec btn-s" type="button">Select</button></li>' for a, pr, s, r in cand)
    return f"""<header class="section"><p class="label">Broadcast desk · owner only</p><h1 class="h1" style="font-size:38px">Broadcast authorization</h1><p class="small">Only you decide what the platform broadcasts. Each change needs a reason and a fresh authenticator code and is audited.</p></header>
<div class="grid g-2" style="align-items:start"><div class="section" style="gap:20px">
<section class="panel" aria-labelledby="ca"><div class="ph"><h2 id="ca" class="h2">1 · Select a match</h2></div><ul class="list">{cl}</ul></section>
<section class="panel" aria-labelledby="au"><div class="ph"><h2 id="au" class="h2">2 · Authorize QF2</h2></div><form class="pb section" onsubmit="return false">
<div class="field"><label for="rs">Reason</label><input id="rs" class="input" value="Quarter-final with a regional rivalry"></div>
<div class="field"><label for="mf">Authenticator code</label><input id="mf" class="input" inputmode="numeric" autocomplete="one-time-code"></div>
<button class="btn btn-pri" type="button">{icon('check')}Authorize for broadcast</button><p class="small">Authorized matches appear in the operators' queue. Nothing is on air until an operator switches to it.</p></form></section></div>
<div class="section" style="gap:20px">
<section class="panel" aria-labelledby="aq"><div class="ph"><h2 id="aq" class="h2">Authorized</h2></div><ul class="list">
<li><span class="grow"><b>QF1 · PHR v DSH</b><br><span class="small">On air · 1,240 watching</span></span>{st('onair')}<button class="btn btn-danger btn-s" type="button">{icon('eye-off')}Hide from platform now</button></li>
<li><span class="grow"><b>QF3 · CDR v SHM</b><br><span class="small">{t('2026-12-17T22:15Z')}</span></span><button class="btn btn-sec btn-s" type="button">Remove authorization</button></li></ul></section>
<section class="panel" aria-labelledby="pv"><div class="ph"><h2 id="pv" class="h2">Provider controls (outside the platform)</h2></div><div class="pb section"><p class="small">"Hide from platform now" removes the stream from every platform page at once. It doesn't stop the stream at YouTube.</p><p class="small">Ending the stream, the YouTube page, the recording and its visibility are controlled in YouTube Studio by the channel owner. The platform can't change them.</p></div></section></div></div>"""


CR_VIEWS = [("operator", "Operator view"), ("requested", "Operator requested QF2"), ("owner", "Owner: select and authorize"), ("authorized", "QF2 authorized"),
            ("removed", "QF3 authorization removed"), ("hidden", "QF1 hidden while live"), ("final-ready", "Fixture final: Final result on")]


def control_room():
    V = {k: cr_view(k) for k, _ in CR_VIEWS}
    body = f'<div class="wrap page" style="gap:20px" id="crv">{V["operator"]}</div><div class="wrap">{demo()}</div>'
    js = f"""<script>const CR={json.dumps(V)};function show(){{const k=location.hash.slice(1);if(!CR[k])return;crv.innerHTML=CR[k];document.querySelectorAll('[data-proto]').forEach(a=>a.toggleAttribute('aria-current',a.dataset.proto===k))}}addEventListener('hashchange',show);show()</script>"""
    return shell("Control room", body, "Watch", proto=proto_panel("broadcast control", [("Views", CR_VIEWS)], "operator"), extra=js)


def graphics():
    def fr(tag, inner, c1="#8a1c24", c2="#1d1a18"):
        return f'<div class="bscreen" style="--cc1:{c1};--cc2:{c2}"><span class="frame-tag">{tag}</span>{inner}</div>'
    body = f"""<div class="wrap page"><header class="section"><h1 class="h1">Broadcast graphics</h1><p class="small">Full-screen frames the operator can put on air. Official scores come from the match room; anything typed by the operator is marked unofficial.</p></header>
<div class="grid g-2">
{fr('Starting soon', f'<span class="small" style="color:#fff">Arab Clan Cup · Quarter-final 3</span><span class="big">Cedars United v <bdi>صقور الشام</bdi></span><span class="cd" style="color:#fff;font-size:44px">04<small>m</small>59<small>s</small></span><span class="note">Kick-off {t("2026-12-17T22:15Z")} your time</span>', '#1b7f4e', '#3b1d5e')}
{fr('Intermission', '<span class="big">Back after game 4</span><span class="note">Pharaohs FC 2–1 Desert Hawks · games · official</span>')}
{fr('Technical difficulties', f'{icon("monitor-off","i")}<span class="big" style="font-size:44px">We\'ll be right back</span><span class="note">The match continues. Results are only affected by the match room, not the stream.</span>', '#3a3f48', '#16191e')}
{fr('Final result · preview, available only when the fixture is final', f'<span class="small" style="color:#fff">Quarter-final 1 · final, all 5 games confirmed</span><span style="display:flex;gap:24px;align-items:center">{crest("PHR",56)}<span class="big" style="font-size:88px">3–2</span>{crest("DSH",56)}</span><span class="note">Pharaohs FC advance to the semi-final</span>', '#c8962a', '#1a1a1a')}
</div>
<div class="notice">{icon('info')}<span>The final-result frame turns on only when the match room marks the fixture final. While a game is in progress or the fixture is unresolved, the button is disabled and says why.</span></div>{demo()}</div>"""
    return shell("Broadcast graphics", body, "Watch")
