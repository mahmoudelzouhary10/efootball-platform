"""Component library v2 with the canonical state matrix."""
from kit import STATES, chip, crest, demo, icon, shell, st, t
from pages_2 import composer, counter, ev, msg

USE = {
 "scheduled": "Has a date; nothing to do yet", "ready": "Check-in or room open; the player can act now", "progress": "Both joined the room; the platform doesn't see the game",
 "report": "This player must report", "waiting": "This player is done; the other side hasn't acted", "disputed": "Reports differ; a case opened automatically",
 "review": "A referee is handling it (also no-show, disconnect, appeal)", "confirmed": "Both reports agreed; counts", "decided": "A referee decided; counts, appealable",
 "cancelled": "Won't be played; consequence per the competition's rules", "onair": "Selected by the owner and live on the broadcast. Nothing else is amber",
}


def sw(name, var, use):
    return f'<li class="obl"><span style="width:36px;height:36px;border-radius:8px;background:var({var});box-shadow:inset 0 0 0 1px var(--line-2);flex:none"></span><span class="grow"><b>{name}</b> <code class="small">{var}</code><br><span class="small">{use}</span></span></li>'


def sec(id_, title, inner, note=""):
    n = f'<span class="small">{note}</span>' if note else ""
    return f'<section class="section" aria-labelledby="{id_}"><div class="sh2"><h2 id="{id_}" class="h2">{title}</h2>{n}</div><div class="panel pb section">{inner}</div></section>'


def components():
    matrix = "".join(f'<tr><td>{st(k)}</td><td><code class="small">c-{v[0]}</code></td><td class="small">{USE[k]}</td></tr>' for k, v in STATES.items())
    colours = "".join([sw("Ground", "--bg", "Page"), sw("Surface 1–3", "--s1", "Panels, raised parts, hover"), sw("Chalk", "--chalk", "Primary buttons, scores"),
                       sw("Signal", "--act", "Needs you: ready, your turn, links, focus"), sw("Amber", "--live", "On air only"), sw("Green", "--ok", "Confirmed, verified"),
                       sw("Red", "--bad", "Disputed, under review, errors"), sw("Gold", "--gold", "Referee decision, official, trophies"), sw("Orange", "--warn", "Offline, deadlines close, unofficial broadcast data")])
    type_ = """<p class="h1" style="font-size:46px">Archivo 800, 88% width: headlines</p><p class="h2">Archivo 750: section titles</p>
<p style="display:flex;gap:24px;align-items:baseline"><span class="score-xl">2–1</span><span class="score-l">3–1</span><span class="score-m">1–0</span></p>
<p>IBM Plex Sans 15/1.55: everything you read, including all status words.</p><p class="small">Small 13: meta lines, hints</p><p dir="auto">نص المستخدم بخط IBM Plex Sans Arabic · 日本語 · Português</p>
<p class="small">Scores use Archivo at 66% width with tabular numbers, so 1–1 and 10–11 keep their place.</p>"""
    btns = f"""<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button class="btn btn-pri">Primary</button><button class="btn btn-act">{icon('log-in')}Your action</button><button class="btn btn-sec">Secondary</button><button class="btn btn-ghost">Ghost</button><button class="btn btn-danger">{icon('square')}Danger</button><button class="btn btn-pri" disabled>Disabled</button><button class="btn btn-pri" aria-busy="true">{icon('loader-circle')}Sending…</button></div>
<p class="small">Chalk is the default primary. Signal teal is used only for the action the match state asks of you (check in, report), so it stands out from everything else on the page.</p>"""
    board = f"""<div class="board" style="--h1:#c8962a;--a1:#d8682b;border-radius:12px"><span class="band h"></span><span class="band a"></span><div class="side2">{crest('PHR',40)}<div class="nm2" style="font-size:22px">Pharaohs FC</div></div><div class="mid2"><span class="score-l">2–1</span><span class="small">so far · not final</span></div><div class="side2 a">{crest('DSH',40)}<div class="nm2" style="font-size:22px">Desert Hawks</div></div></div>
<p class="small">Matchday scoreboard: each side carries its club colour band. The middle label always says whether the score is final.</p>"""
    cov = f"""<div class="grid g-2" style="gap:12px"><div class="cover card" style="--cc1:#8a1c24;--cc2:#1d1a18"><div class="cv-in"><div>{chip('gold','Official','badge-check')}</div><div><div class="cv-t">Arab Clan Cup</div><div class="cv-s">Season 1</div></div></div></div><div class="cover card" style="--cc1:#3c4a12;--cc2:#141a0b"><div class="cv-in"><div>{chip('act','Verified organizer','badge-check')}</div><div><div class="cv-t">A very long competition name for testing</div><div class="cv-s">Wraps, never truncates</div></div></div></div></div>
<p class="small">Competition cover: the organizer picks two colours; the pitch geometry and type are generated, so every event looks designed without uploading art. An uploaded banner can replace the colour field.</p>"""
    expl = """<dl class="explain"><div><dt>What happened</dt><dd>You reported 2–1.</dd></div><div><dt>What happens next</dt><dd>Saud has until 23:55.</dd></div><div><dt>What you need to do</dt><dd>Nothing.</dd></div></dl><p class="small">Every match and case state uses this explainer. No state ships without all three lines.</p>"""
    misc = f"""<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center"><span class="plate"><b>1688</b><span>Rating · #14</span></span><span class="cd">00<small>h</small>21<small>m</small></span><span class="fmt">{icon('users')}Clan</span><span class="fmt">{icon('layers')}Best of 3</span><span class="fmt">{icon('git-fork')}Knockout</span><span class="ptag">{icon('lock')}2 players + referee</span><span class="prov">2–1 sent</span></div>
<div class="cabinet"><div class="plaque">{icon('trophy')}<b>Champion</b><span class="small">Gold</span></div><div class="plaque silver">{icon('medal')}<b>Runner-up</b><span class="small">Silver</span></div><div class="plaque bronze">{icon('award')}<b>Semi-final</b><span class="small">Bronze</span></div></div>"""
    net = f"""<div class="netbar off">{icon('wifi-off')}Offline. Actions wait until you reconnect.</div><div class="upl"><div class="row"><span>{icon('image','i i-s')} final-score.jpg</span><span class="small">62%</span></div><div class="meter"><i style="width:62%"></i></div></div><div class="upl"><div class="row"><span>{icon('image','i i-s')} final-score.jpg</span><span style="color:var(--bad);font-weight:600">Failed</span></div><div class="meter bad"><i style="width:64%"></i></div></div>"""
    conv = f"""<ol class="msgs" style="padding:0">{ev('ok','circle-check','Event: game confirmed')}{ev('bad','triangle-alert','Event: case opened')}{msg('Omar.Ref','Message with a role badge','23:08','Referee',av='OR')}{msg('Rami_Fx','Your own message','23:10',me=True,av='R')}{msg('Saud_GK','رسالة بالعربي في نفس المحادثة','23:11',av='SG')}</ol>{composer('Composer')}"""
    report = f"""{counter('Rami_Fx (you)',2,'Your')}{counter('Saud_GK',1,'Opponent')}<p class="small">Step 1 enters, step 2 reviews with "You can't edit this after sending", then send. A bottom sheet on phones, a dialog on desktop; focus moves to the title and returns to "Report result" on close.</p>"""
    body = f"""<div class="wrap page"><header class="section"><h1 class="h1">Component library v2</h1><p class="small">Every component across the screens, with its states. Source: <code>d2/arena.css</code>.</p></header>
<section class="section" aria-labelledby="sm"><div class="sh2"><h2 id="sm" class="h2">State matrix</h2><span class="small">Word + icon always; colour only reinforces</span></div><div class="panel" style="overflow-x:auto"><table class="t"><thead><tr><th>State</th><th>Class</th><th>Use</th></tr></thead><tbody>{matrix}</tbody></table></div>
<p class="small">Amber means "On air" and nothing else. "In progress" is neutral with a gamepad icon. Dashed outlines are always provisional: "Awaiting opponent", or a sent score.</p></section>
<div class="grid g-2" style="align-items:start"><div class="section" style="gap:28px">{sec('cl','Colour',f'<ul class="rows" style="margin:-16px -18px">{colours}</ul>','One meaning each')}{sec('ty','Type',type_,'Archivo · IBM Plex Sans')}{sec('bt','Buttons',btns)}{sec('ex','State explainer',expl)}{sec('nw','Network and upload',net)}</div>
<div class="section" style="gap:28px">{sec('bd','Scoreboard',board)}{sec('cv','Competition cover',cov)}{sec('ms','Plates, badges, trophies',misc)}{sec('rp','Result report',report)}{sec('cvs','Conversation',conv)}</div></div>{demo()}</div>"""
    return shell("Components v2", body, None)
