"""Direction A — Matchday. The printed matchday programme and the stadium board: light paper,
pitch green, a card-red for anything that needs action, gold only for Official. Big condensed
numerals for scores and kick-off times; fixtures read like a programme, not like cards."""
from data import (ACTIVITY, ANNOUNCEMENT, BROADCAST, CHAT, CLANS, DEMO_NOTE, FEATURED, LIVE,
                  OPEN_REG, QUARTERS, RANKING, RESULTS, SERIES, UPCOMING, YOUR_GAME, icon)

FONTS = ["big-shoulders-display/700.css", "big-shoulders-display/800.css", "public-sans/400.css",
         "public-sans/600.css", "public-sans/700.css", "ibm-plex-sans-arabic/500.css"]

CSS = r"""
:root{--paper:#f4f5f1;--sheet:#ffffff;--ink:#14201a;--muted:#55635b;--line:#d5dbd3;--pitch:#0c5a3c;--pitch-2:#e3efe7;
--red:#c8102e;--red-2:#fbe7ea;--gold:#9a7212;--gold-2:#f6edd5;--blue:#1d4ed8;
--d:'Big Shoulders Display',Impact,sans-serif;--t:'Public Sans',system-ui,sans-serif;--ar:'IBM Plex Sans Arabic',sans-serif}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.5 var(--t)}
bdi,[dir=auto]{font-family:var(--t),var(--ar)}
a{color:inherit}
.i{width:20px;height:20px;stroke-width:2;flex:none}
.wrap{max-width:1280px;margin:0 auto;padding:0 32px}
header.top{background:var(--pitch);color:#fff}
header.top .wrap{display:flex;align-items:center;gap:28px;height:64px}
.brand{font:800 26px/1 var(--d);letter-spacing:.5px;text-decoration:none;display:flex;align-items:center;gap:10px}
.brand b{display:inline-grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#fff;color:var(--pitch);font-size:18px}
nav.main{display:flex;gap:4px;flex:1}
nav.main a{text-decoration:none;font-weight:600;font-size:15px;padding:8px 12px;border-radius:6px;opacity:.85}
nav.main a[aria-current]{opacity:1;background:rgba(255,255,255,.14)}
.tools{display:flex;gap:6px}
.tool{position:relative;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;color:#fff;text-decoration:none}
.tool:hover{background:rgba(255,255,255,.12)}
.badge{position:absolute;top:6px;right:5px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--red);color:#fff;font:700 11px/18px var(--t);text-align:center}
.me{display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px}
.av{width:32px;height:32px;border-radius:50%;background:#fff;color:var(--pitch);display:grid;place-items:center;font:800 15px var(--d)}
.notice{background:var(--gold-2);border-bottom:1px solid #e7d7a6;font-size:14px}
.notice .wrap{display:flex;gap:10px;align-items:center;min-height:44px}
.notice .i{color:var(--gold)}
h1,h2,h3{margin:0}
.kicker{font:700 14px var(--t);color:var(--pitch)}
.display{font:800 64px/.92 var(--d);letter-spacing:-.5px}
.sec-h{display:flex;align-items:baseline;justify-content:space-between;gap:16px;border-bottom:3px solid var(--ink);padding-bottom:6px;margin-bottom:4px}
.sec-h h2{font:800 30px/1 var(--d)}
.sec-h a{font-size:14px;font-weight:600;color:var(--pitch);text-decoration:none}
.grid{display:grid;grid-template-columns:minmax(0,8fr) minmax(0,4fr);gap:40px;padding:32px 0 64px}
.stack{display:flex;flex-direction:column;gap:40px}
.crest{width:var(--s,40px);height:var(--s,40px);border-radius:50%;flex:none;background:conic-gradient(var(--c1) 0 50%,var(--c2) 0 100%);box-shadow:inset 0 0 0 3px var(--sheet),0 0 0 1px var(--line)}
/* programme fixtures */
.fixtures{list-style:none;margin:0;padding:0}
.fx{display:grid;grid-template-columns:84px minmax(0,1fr) 110px minmax(0,1fr) 150px;align-items:center;gap:16px;padding:16px 0;border-bottom:1px solid var(--line)}
.fx .when{font:800 34px/1 var(--d)}
.fx .when small{display:block;font:600 12px var(--t);color:var(--muted);margin-top:4px}
.side{display:flex;align-items:center;gap:12px;font-weight:700;font-size:17px;min-width:0}
.side.away{flex-direction:row-reverse;text-align:right}
.side span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.score{font:800 44px/1 var(--d);text-align:center;font-variant-numeric:tabular-nums}
.score.tbd{color:var(--muted);font-size:24px}
.state{display:inline-flex;align-items:center;gap:6px;font:700 13px var(--t);padding:6px 10px;border-radius:999px;justify-self:end;white-space:nowrap}
.s-live{background:var(--red-2);color:var(--red)}
.s-cast{background:var(--red);color:#fff}
.s-up{background:var(--pitch-2);color:var(--pitch)}
.s-done{background:#ebeeea;color:var(--muted)}
.dot{width:8px;height:8px;border-radius:50%;background:currentColor}
.s-live .dot{animation:p 1.6s infinite}@keyframes p{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.s-live .dot{animation:none}}
/* broadcast feature */
.cast{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);background:var(--ink);color:#fff;border-radius:4px;overflow:hidden;text-decoration:none}
.cast .frame{min-height:100%;aspect-ratio:16/9;background:radial-gradient(120% 90% at 30% 20%,#2a6e4f,#0c2a1e 70%);position:relative;display:grid;place-items:center}
.cast .play{width:72px;height:72px;border-radius:50%;background:#fff;color:var(--ink);display:grid;place-items:center}
.cast .play .i{width:30px;height:30px;margin-left:4px}
.bug{position:absolute;left:16px;top:16px;display:flex;align-items:stretch;font:800 20px/1 var(--d);border-radius:3px;overflow:hidden}
.bug span{padding:8px 10px;background:#fff;color:var(--ink)}
.bug .sc{background:var(--red);color:#fff}
.cast .info{padding:24px;display:flex;flex-direction:column;gap:10px}
.cast h3{font:800 34px/1 var(--d)}
.cast .meta{color:#c8d2cb;font-size:14px}
/* ticket */
.ticket{background:var(--sheet);border:2px solid var(--ink);border-radius:6px;position:relative}
.ticket .top{padding:18px 20px;border-bottom:2px dashed var(--line)}
.ticket .top .kicker{color:var(--red)}
.ticket .vs{display:flex;align-items:center;gap:12px;margin-top:10px}
.ticket .vs .name{font:800 28px/1 var(--d)}
.ticket .vs .x{font:700 14px var(--t);color:var(--muted)}
.ticket .bot{padding:16px 20px;display:flex;flex-direction:column;gap:12px}
.ticket .row{display:flex;justify-content:space-between;font-size:14px}
.ticket .row b{font:800 26px/1 var(--d)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 20px;border-radius:6px;font:700 16px var(--t);text-decoration:none;border:2px solid transparent;cursor:pointer}
.btn-red{background:var(--red);color:#fff}
.btn-ink{background:var(--ink);color:#fff}
.btn-line{border-color:var(--ink);background:transparent;color:var(--ink)}
.btn-sm{min-height:40px;font-size:14px;padding:0 14px}
/* table */
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th{font:700 12px var(--t);color:var(--muted);text-align:left;padding:10px 6px;border-bottom:1px solid var(--line)}
td{padding:12px 6px;border-bottom:1px solid var(--line);font-size:15px}
td.pos{font:800 22px var(--d);width:36px}
td.pts{font:800 20px var(--d);text-align:right}
td.mv{font-size:13px;text-align:right;color:var(--pitch);font-weight:700}td.mv.n{color:var(--red)}
.list{list-style:none;margin:0;padding:0}
.list li{padding:12px 0;border-bottom:1px solid var(--line);font-size:15px;display:flex;gap:10px}
.list li .i{color:var(--pitch);margin-top:2px}
.reg{background:var(--sheet);border:1px solid var(--line);border-left:6px solid var(--pitch);padding:18px 20px;border-radius:4px;display:flex;flex-direction:column;gap:10px}
.reg h3{font:800 28px/1 var(--d)}
.bar{height:10px;background:var(--pitch-2);border-radius:5px;overflow:hidden}.bar i{display:block;height:100%;background:var(--pitch)}
.req{display:flex;gap:8px;align-items:flex-start;font-size:14px;color:var(--muted)}
.feat{display:grid;grid-template-columns:1fr 1fr;gap:0;border:2px solid var(--ink);border-radius:4px;overflow:hidden}
.feat a{padding:18px 20px;text-decoration:none;display:flex;flex-direction:column;gap:6px;background:var(--sheet)}
.feat a+a{border-left:2px solid var(--ink)}
.tier{align-self:flex-start;font:700 12px var(--t);padding:3px 8px;border-radius:3px;background:var(--gold-2);color:var(--gold);display:inline-flex;gap:5px;align-items:center}
.tier .i{width:14px;height:14px}
.feat h3{font:800 36px/1 var(--d)}
.demo{font-size:13px;color:var(--muted);padding:24px 0 40px;border-top:1px solid var(--line)}
.tabbar{display:none}
/* match room */
.mhead{background:var(--pitch);color:#fff;padding:22px 0 28px}
.mhead .crumbs{font-size:14px;color:#cfe3d7;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.board{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:28px;margin-top:16px}
.board .team{display:flex;align-items:center;gap:16px;font:800 40px/1 var(--d);min-width:0}
.board .team.away{flex-direction:row-reverse;text-align:right}
.board .agg{font:800 88px/.9 var(--d);font-variant-numeric:tabular-nums;display:flex;gap:18px;align-items:center}
.board .team .tagm{display:none}
.board .agg small{font:600 13px var(--t);display:block;text-align:center;color:#cfe3d7}
.mgrid{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:36px;padding:32px 0 64px}
.sheet{background:var(--sheet);border:1px solid var(--line);border-radius:4px}
.sheet h2{font:800 26px/1 var(--d);padding:16px 20px;border-bottom:3px solid var(--ink)}
.games{list-style:none;margin:0;padding:0}
.game{display:grid;grid-template-columns:42px minmax(0,1fr) 90px minmax(0,1fr) 30px;gap:12px;align-items:center;padding:14px 20px;border-bottom:1px solid var(--line)}
.game .n{font:800 26px var(--d);color:var(--muted)}
.game .p{font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.game .p.r{text-align:right}
.game .sc{font:800 30px var(--d);text-align:center}
.game .ok{color:var(--pitch)}.game .warn{color:var(--gold)}
.game .note{grid-column:2/5;font-size:13px;color:var(--muted);margin-top:-6px}
.game.mine{background:var(--red-2);box-shadow:inset 6px 0 0 var(--red)}
.steps{list-style:none;margin:0;padding:16px 20px;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;counter-reset:s}
.steps li{font:600 13px var(--t);text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px;color:var(--muted)}
.steps li::before{counter-increment:s;content:counter(s);width:30px;height:30px;border-radius:50%;display:grid;place-items:center;border:2px solid var(--line);font:800 16px var(--d);background:#fff}
.steps li.done::before{content:'✓';background:var(--pitch);border-color:var(--pitch);color:#fff}
.steps li.now{color:var(--ink)}.steps li.now::before{border-color:var(--red);color:var(--red)}
.room{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 20px 16px;padding:14px 16px;background:var(--paper);border:1px dashed #9aa79f;border-radius:4px}
.room code{font:800 26px var(--d);letter-spacing:3px}
.report{padding:0 20px 20px;display:flex;flex-direction:column;gap:14px}
.steppers{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.stepper{border:2px solid var(--ink);border-radius:6px;padding:10px;display:flex;flex-direction:column;gap:6px;align-items:center}
.stepper .who{font-size:13px;font-weight:700;white-space:nowrap}
.stepper .ctl{display:flex;align-items:center;gap:10px}
.stepper button{width:44px;height:44px;border-radius:50%;border:2px solid var(--ink);background:#fff;font:800 22px var(--d);cursor:pointer}
.stepper output{font:800 48px/1 var(--d);min-width:40px;text-align:center}
.hint{font-size:13px;color:var(--muted);display:flex;gap:8px}
.upload{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 14px;border:2px dashed var(--line);border-radius:6px;font-size:14px;color:var(--muted)}
.chat{display:flex;flex-direction:column}
.chat .msgs{list-style:none;margin:0;padding:16px 20px;display:flex;flex-direction:column;gap:12px}
.msg .who{font-size:13px;font-weight:700}
.msg .who em{font-style:normal;font-weight:600;color:var(--gold);margin-left:6px}
.msg p{margin:2px 0 0;font-size:15px}
.msg time{font-size:12px;color:var(--muted);margin-left:6px;font-weight:400}
.compose{display:flex;gap:8px;padding:12px 20px 18px;border-top:1px solid var(--line)}
.compose input{flex:1;min-height:48px;border:1px solid var(--line);border-radius:6px;padding:0 14px;font:inherit}
.private{display:flex;gap:8px;align-items:center;font-size:13px;color:var(--muted);padding:10px 20px;background:var(--paper);border-bottom:1px solid var(--line)}
.side-col{display:flex;flex-direction:column;gap:24px}
.opp{display:flex;align-items:center;gap:14px;padding:16px 20px}
.form{display:flex;gap:4px;margin-top:4px}.form b{width:22px;height:22px;border-radius:3px;display:grid;place-items:center;font:800 13px var(--d);color:#fff;background:var(--pitch)}.form b.l{background:var(--red)}
.rules{padding:12px 20px 18px;font-size:14px}
.rules li{margin:6px 0}
.segs{display:none}
.mobile-action{display:none}
@media (max-width:860px){
 .wrap{padding:0 16px}
 nav.main,.me span{display:none}
 header.top .wrap{height:56px;gap:8px}.brand{flex:1;font-size:22px}
 .grid,.mgrid{grid-template-columns:minmax(0,1fr);gap:28px;padding:20px 0 140px}
 .mgrid [data-pane],.grid>*{min-width:0}
 .crumbs .long{display:none}
 .board .team .full{display:none}.board .team .tagm{display:inline}
 .display{font-size:42px}
 .fx{grid-template-columns:56px minmax(0,1fr) auto;grid-template-areas:"w h st" "w a sc";row-gap:6px;column-gap:12px;padding:14px 0}
 .fx .when{grid-area:w;font-size:26px}.fx .side.home{grid-area:h}.fx .side.away{grid-area:a;flex-direction:row;text-align:left}
 .fx .score{grid-area:sc;font-size:30px}.fx .state{grid-area:st}
 .fx .score.tbd{font-size:16px}
 .side{font-size:15px}.crest{--s:28px!important}
 .cast{grid-template-columns:1fr}.cast .info{padding:16px}.cast h3{font-size:26px}
 .feat{grid-template-columns:1fr}.feat a+a{border-left:0;border-top:2px solid var(--ink)}
 .sec-h h2{font-size:26px}
 .tabbar{display:grid;grid-template-columns:repeat(5,1fr);position:fixed;left:0;right:0;bottom:0;background:var(--sheet);border-top:2px solid var(--ink);padding-bottom:env(safe-area-inset-bottom);z-index:20}
 .tabbar a{display:flex;flex-direction:column;align-items:center;gap:2px;min-height:58px;justify-content:center;font:600 11px var(--t);text-decoration:none;color:var(--muted);position:relative}
 .tabbar a[aria-current]{color:var(--pitch)}.tabbar a[aria-current]::before{content:'';position:absolute;top:-2px;left:22%;right:22%;height:4px;background:var(--pitch)}
 .tabbar .badge{top:4px;right:calc(50% - 22px)}
 .mhead{padding:14px 0 16px;position:sticky;top:0;z-index:15}
 .board{gap:10px;margin-top:8px}.board .team{font-size:20px;gap:8px}.board .agg{font-size:48px;gap:8px}
 .board .team .crest{--s:30px!important}
 .board .team span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .segs{display:grid;grid-template-columns:repeat(4,1fr);position:sticky;top:var(--hh,118px);z-index:14;background:var(--paper);border-bottom:2px solid var(--ink)}
 .segs a{min-height:48px;display:flex;align-items:center;justify-content:center;gap:6px;font:700 14px var(--t);text-decoration:none;color:var(--muted);position:relative}
 .segs a[aria-selected=true]{color:var(--ink);box-shadow:inset 0 -4px 0 var(--red)}
 .segs .badge{position:static;margin-left:2px}
 [data-pane]{display:none}[data-pane].on{display:flex}
 .mgrid>div{display:contents}
 .mgrid [data-pane].sheet{display:none}.mgrid [data-pane].sheet.on{display:block}
 .game{grid-template-columns:30px minmax(0,1fr) 64px minmax(0,1fr);padding:12px 14px}.game .ok,.game .warn{display:none}
 .game .sc{font-size:24px}.game .note{grid-column:2/5}
 .steps{padding:14px 8px}.steps li{font-size:11px}
 .mobile-action{display:flex;gap:10px;position:fixed;left:0;right:0;bottom:calc(58px + env(safe-area-inset-bottom));padding:10px 16px;background:var(--sheet);border-top:1px solid var(--line);z-index:19}
 .mobile-action .btn{flex:1;white-space:nowrap;padding:0 12px}
 .steppers{grid-template-columns:minmax(0,1fr)}
 .stepper{flex-direction:row;justify-content:space-between;padding:8px 12px}
 .stepper .who{white-space:normal;font-size:14px}
 .stepper output{font-size:40px}
 .room .btn{white-space:nowrap}
}
"""


def crest(tag, size=40):
    c = CLANS[tag]
    return f'<span class="crest" style="--c1:{c["c1"]};--c2:{c["c2"]};--s:{size}px" aria-hidden="true"></span>'


def clan_name(tag):
    return f'<bdi>{CLANS[tag]["name"]}</bdi>'


def shell(title, body, current, extra_head=""):
    fonts = "".join(f'<link rel="stylesheet" href="../../node_modules/@fontsource/{f}">' for f in FONTS)
    nav = [("Home", "house", "home.html"), ("Competitions", "trophy", "#"), ("My Matches", "swords", "match.html"),
           ("Community", "users", "#"), ("Profile", "circle-user", "#")]
    top = "".join(f'<a href="{h}"{" aria-current=page" if n == current else ""}>{n}</a>' for n, _, h in nav)
    tab = "".join(
        f'<a href="{h}"{" aria-current=page" if n == current else ""}>{icon(i)}{n}'
        + ('<span class="badge">1</span>' if n == "My Matches" else "") + "</a>" for n, i, h in nav)
    return f"""<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>{title} · Direction A, Matchday</title>
{fonts}<style>{CSS}</style>{extra_head}</head><body>
<header class="top"><div class="wrap">
<a class="brand" href="home.html"><b>e</b>eFootball Platform</a>
<nav class="main" aria-label="Main">{top}</nav>
<div class="tools"><a class="tool" href="#" aria-label="Notifications, 3 unread">{icon('bell')}<span class="badge">3</span></a>
<a class="tool" href="#" aria-label="Messages, 2 unread">{icon('message-circle')}<span class="badge">2</span></a></div>
<div class="me"><span class="av">R</span><span>Rami_Fx</span></div>
</div></header>
{body}
<nav class="tabbar" aria-label="Main">{tab}</nav>
</body></html>"""


def state_chip(q):
    s = q["state"]
    if s == "broadcast":
        return f'<span class="state s-cast">{icon("radio")}Live broadcast</span>'
    if s == "live":
        return '<span class="state s-live"><span class="dot"></span>In progress</span>'
    if s == "upcoming":
        return f'<span class="state s-up">{icon("clock")}Upcoming</span>'
    return '<span class="state s-done">Full time</span>'


def home():
    fx = ""
    for q in sorted(QUARTERS, key=lambda q: q['time']):
        sc = f'{q["score"][0]}–{q["score"][1]}' if q["state"] != "upcoming" else "v"
        fx += f"""<li class="fx"><div class="when">{q['time']}<small>{q['id']}</small></div>
<div class="side home">{crest(q['home'])}<span>{clan_name(q['home'])}</span></div>
<div class="score{' tbd' if q['state'] == 'upcoming' else ''}" aria-label="score">{sc}</div>
<div class="side away">{crest(q['away'])}<span>{clan_name(q['away'])}</span></div>{state_chip(q)}</li>"""
    rank = "".join(f'<tr><td class="pos">{p}</td><td><b>{n}</b> <span style="color:var(--muted);font-size:13px">{c}</span></td><td class="pts">{pts}</td><td class="mv{" n" if mv.startswith("-") else ""}">{mv}</td></tr>' for p, n, c, pts, mv in RANKING)
    live = "".join(f'<li>{icon("activity")}<span><b>{m["home"]} {m["score"][0]}–{m["score"][1]} {m["away"]}</b><br><span style="color:var(--muted);font-size:13px">{m["comp"]}, {m["stage"]}. {m["min"]}</span></span></li>' for m in LIVE if m["stage"] != "QF2")
    up = "".join(f'<li>{icon("calendar-clock")}<span><b><bdi>{m["home"]}</bdi> v <bdi>{m["away"]}</bdi></b><br><span style="color:var(--muted);font-size:13px">{m["comp"]}, {m["stage"]}. {m["time"]} UTC</span></span></li>' for m in UPCOMING)
    res = "".join(f'<li>{icon("flag")}<span><b>{m["home"]} {m["score"][0]}–{m["score"][1]} {m["away"]}</b><br><span style="color:var(--muted);font-size:13px">{m["comp"]}, {m["stage"]}</span></span></li>' for m in RESULTS)
    act = "".join(f'<li>{icon("megaphone")}<span>{a}</span></li>' for a in ACTIVITY)
    feat = "".join(f'<a href="#"><span class="tier">{icon("award")}{f["tier"]}</span><h3>{f["name"]}</h3><b>{f["stage"]}</b><span style="color:var(--muted);font-size:14px">{f["detail"]}</span></a>' for f in FEATURED)
    filled, total = OPEN_REG["places"]
    body = f"""
<div class="notice"><div class="wrap">{icon('info')}<span>{ANNOUNCEMENT}</span></div></div>
<main class="wrap"><div class="grid">
<div class="stack">
 <section aria-labelledby="today"><p class="kicker">Saturday matchday</p><h1 id="today" class="display">Quarter-finals,<br>Arab Clan Cup</h1></section>
 <section aria-labelledby="fx"><div class="sec-h"><h2 id="fx">Tonight's fixtures</h2><a href="#">Full bracket</a></div><ol class="fixtures">{fx}</ol></section>
 <section aria-labelledby="bc"><div class="sec-h"><h2 id="bc">Live broadcast</h2><a href="#">Schedule</a></div>
 <a class="cast" href="#"><div class="frame"><div class="bug"><span>PHR</span><span class="sc">{BROADCAST['score'][0]}–{BROADCAST['score'][1]}</span><span>DSH</span></div><span class="play">{icon('play')}</span></div>
 <div class="info"><span class="state s-cast" style="align-self:flex-start">{icon('radio')}{BROADCAST['status']}</span><h3>{BROADCAST['title']}</h3><span class="meta">{BROADCAST['comp']}. {BROADCAST['caster']}. {BROADCAST['viewers']:,} watching.</span><span class="meta">Only matches chosen by the platform are broadcast. Other matches show live scores only.</span></div></a></section>
 <section aria-labelledby="ft"><div class="sec-h"><h2 id="ft">Official competitions</h2><a href="#">All competitions</a></div><div class="feat">{feat}</div></section>
 <section aria-labelledby="lv" style="display:grid;grid-template-columns:1fr 1fr;gap:32px" class="pair">
  <div><div class="sec-h"><h2 id="lv">Also live</h2></div><ul class="list">{live}</ul></div>
  <div><div class="sec-h"><h2>Later tonight</h2></div><ul class="list">{up}</ul></div>
 </section>
</div>
<aside class="stack">
 <section aria-labelledby="next"><div class="sec-h"><h2 id="next">Your next match</h2></div>
 <div class="ticket"><div class="top"><p class="kicker">QF2, game 4 of 5. Room ready</p>
 <div class="vs">{crest('NKN',34)}<span class="name">Rami_Fx</span><span class="x">v</span><span class="name">Badr_Atlas</span>{crest('ATL',34)}</div>
 <p style="margin:10px 0 0;font-size:14px;color:var(--muted)">Nile Knights lead the series 2–1</p></div>
 <div class="bot"><div class="row"><span>Report by</span><b>21:55 UTC</b></div><a class="btn btn-red" href="match.html">{icon('door-open')}Open match room</a></div></div></section>
 <section aria-labelledby="reg"><div class="sec-h"><h2 id="reg">Registration open</h2></div>
 <div class="reg"><span class="tier" style="background:var(--pitch-2);color:var(--pitch)">{icon('badge-check')}{OPEN_REG['tier']}: {OPEN_REG['organizer']}</span>
 <h3>{OPEN_REG['name']}</h3><span style="font-size:14px">{OPEN_REG['format']}</span>
 <div class="bar" role="img" aria-label="{filled} of {total} places taken"><i style="width:{filled/total*100:.0f}%"></i></div>
 <span style="font-size:14px"><b>{filled}</b> of {total} places. Closes {OPEN_REG['closes']}</span>
 <p class="req">{icon('shield-check')}Needs a verified Game ID. Yours is verified.</p>
 <a class="btn btn-ink btn-sm" href="#">Register</a></div></section>
 <section aria-labelledby="rk"><div class="sec-h"><h2 id="rk">Player ranking</h2><a href="#">Full table</a></div>
 <table><thead><tr><th>#</th><th>Player</th><th style="text-align:right">Rating</th><th style="text-align:right">7 days</th></tr></thead><tbody>{rank}</tbody></table></section>
 <section aria-labelledby="rs"><div class="sec-h"><h2 id="rs">Results</h2></div><ul class="list">{res}</ul></section>
 <section aria-labelledby="cm"><div class="sec-h"><h2 id="cm">Community</h2></div><ul class="list">{act}</ul></section>
</aside></div>
<p class="demo">{DEMO_NOTE}</p></main>
<style>@media (max-width:860px){{.pair{{grid-template-columns:1fr!important}}}}</style>"""
    return shell("Home", body, "Home")


def match():
    s = SERIES
    games = ""
    for g in s["games"]:
        if g["score"]:
            sc = f'{g["score"][0]}–{g["score"][1]}'
            mark = icon("check", "i ok", "confirmed") if "dispute" not in g["note"] else icon("gavel", "i warn", "decided by referee")
        else:
            sc, mark = ("Now" if g["state"] == "yours" else "–"), ""
        games += f"""<li class="game{' mine' if g['state'] == 'yours' else ''}"><span class="n">{g['n']}</span><span class="p">{g['home']}</span><span class="sc">{sc}</span><span class="p r">{g['away']}</span>{mark}<span class="note">{g['note']}</span></li>"""
    steps = "".join(f'<li class="{st}">{n}</li>' for n, st in YOUR_GAME["steps"])
    chat = "".join(f'<li class="msg"><div class="who">{m["who"]}{f"<em>{m[chr(114)+chr(111)+chr(108)+chr(101)]}</em>" if m["role"] else ""}<time>{m["t"]}</time></div><p dir="auto">{m["text"]}</p></li>' for m in CHAT)
    form = "".join(f'<b class="{"l" if r == "L" else ""}">{r}</b>' for r in YOUR_GAME["opp_form"])
    body = f"""
<div class="mhead"><div class="wrap">
<div class="crumbs">{icon('trophy')}<span>{s['competition']}</span><span>/</span><span>{s['stage']}</span><span class="long">/</span><span class="long">{s['format']}</span></div>
<div class="board"><div class="team">{crest('NKN',56)}<span class="full">{clan_name('NKN')}</span><span class="tagm">NKN</span></div>
<div class="agg" aria-label="Series score 2 to 1"><span>{s['score'][0]}</span><small>series</small><span>{s['score'][1]}</span></div>
<div class="team away">{crest('ATL',56)}<span class="full">{clan_name('ATL')}</span><span class="tagm">ATL</span></div></div></div></div>
<nav class="segs" role="tablist" aria-label="Match room">
<a href="#game" role="tab" aria-selected="true" data-tab="game">Your game</a><a href="#chat" role="tab" aria-selected="false" data-tab="chat">Chat<span class="badge">2</span></a>
<a href="#series" role="tab" aria-selected="false" data-tab="series">Series</a><a href="#rules" role="tab" aria-selected="false" data-tab="rules">Rules</a></nav>
<main class="wrap"><div class="mgrid">
<div>
 <section class="sheet on" data-pane="game" aria-labelledby="yg"><h2 id="yg">Your game: game 4</h2>
 <div class="opp">{crest('ATL',44)}<div><b>Badr_Atlas</b> <span style="color:var(--muted);font-size:14px">Atlas Lions. {YOUR_GAME['opp_record']}</span><div class="form" aria-label="Last five: W W L W W">{form}</div></div></div>
 <ol class="steps" aria-label="Progress">{steps}</ol>
 <div class="room"><div><span style="font-size:13px;color:var(--muted)">Room code. {YOUR_GAME['room_host']}</span><br><code aria-label="Room code hidden">•••• ••••</code></div><button class="btn btn-line btn-sm" type="button">{icon('eye')}Show code</button></div>
 <form class="report" aria-labelledby="rp"><h3 id="rp" style="font:800 22px var(--d)">Report the result</h3>
 <div class="steppers"><div class="stepper"><span class="who">Rami_Fx (you)</span><div class="ctl"><button type="button" aria-label="Your goals minus">−</button><output>0</output><button type="button" aria-label="Your goals plus">+</button></div></div>
 <div class="stepper"><span class="who">Badr_Atlas</span><div class="ctl"><button type="button" aria-label="Opponent goals minus">−</button><output>0</output><button type="button" aria-label="Opponent goals plus">+</button></div></div></div>
 <p class="hint">{icon('eye-off')}Badr won't see your report until he sends his. If they don't match, a private case opens with the referee. Silence is never a win.</p>
 <label class="upload">{icon('image-plus')}Add a screenshot of the final score (optional)</label>
 <button class="btn btn-red" type="button">{icon('send')}Send report</button></form></section>
 <section class="sheet" data-pane="series" aria-labelledby="sr"><h2 id="sr">Series</h2><ol class="games">{games}</ol></section>
</div>
<div class="side-col">
 <section class="sheet chat" data-pane="chat" aria-labelledby="ch"><h2 id="ch">Match chat</h2>
 <p class="private">{icon('lock')}Private: you, Badr_Atlas and the referee, Salma.M. Disputes have their own private case.</p>
 <ol class="msgs">{chat}</ol><form class="compose"><input aria-label="Message" placeholder="Message Badr and the referee"><button class="btn btn-ink btn-sm" type="button" aria-label="Send">{icon('send')}</button></form></section>
 <section class="sheet" data-pane="rules" aria-labelledby="ru"><h2 id="ru">Rules for this match</h2><ul class="rules">
 <li>{s['rules_version']}. Referee: {s['referee']}.</li><li>Both players report. Matching reports confirm the game.</li>
 <li>Different reports open a private case. Nothing counts until it's decided.</li><li>No-show after 10 minutes: tell the referee here. The referee decides; silence never wins.</li></ul></section>
</div></div>
<p class="demo">{DEMO_NOTE}</p></main>
<div class="mobile-action"><a class="btn btn-line" href="#chat" data-tab="chat">{icon('message-circle')}Chat</a><a class="btn btn-red" href="#game" data-tab="game">{icon('send')}Report result</a></div>
{TAB_JS}"""
    return shell("Match room", body, "My Matches")


TAB_JS = """<script>
(function(){const panes=[...document.querySelectorAll('[data-pane]')];const tabs=[...document.querySelectorAll('.segs [data-tab]')];
function show(n){if(!panes.some(p=>p.dataset.pane===n))n='game';panes.forEach(p=>p.classList.toggle('on',p.dataset.pane===n));tabs.forEach(t=>t.setAttribute('aria-selected',t.dataset.tab===n))}
document.querySelectorAll('[data-tab]').forEach(t=>t.addEventListener('click',e=>{e.preventDefault();history.replaceState(null,'','#'+t.dataset.tab);show(t.dataset.tab);scrollTo(0,0)}));
show(location.hash.slice(1)||'game');const h=document.querySelector('.mhead');if(h)document.documentElement.style.setProperty('--hh',h.offsetHeight+'px');})();
</script>"""
