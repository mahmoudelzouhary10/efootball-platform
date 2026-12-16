"""Direction B — Broadcast. The language of a live esports production: a deep navy studio,
scorebugs, lower-thirds and cut corners. Two signal colours with fixed meanings: amber means
live, blue means it's your turn to act. Everything else stays quiet."""
from data import (ACTIVITY, ANNOUNCEMENT, BROADCAST, CHAT, CLANS, DEMO_NOTE, FEATURED, LIVE,
                  OPEN_REG, QUARTERS, RANKING, RESULTS, SERIES, UPCOMING, YOUR_GAME, icon)
from a_matchday import TAB_JS

FONTS = ["saira-condensed/600.css", "saira-condensed/700.css", "saira-condensed/800.css",
         "ibm-plex-sans/400.css", "ibm-plex-sans/500.css", "ibm-plex-sans/600.css", "ibm-plex-sans-arabic/500.css"]

CSS = r"""
:root{--bg:#0d1428;--s1:#141d38;--s2:#1c2748;--s3:#26335c;--line:#2c3a66;--ink:#eef2fb;--muted:#9aa8c9;
--live:#ffb31a;--live-ink:#1d1300;--act:#4f8cff;--act-ink:#06142e;--ok:#3ccf8e;--bad:#ff5d6c;--gold:#e8c46a;
--d:'Saira Condensed',sans-serif;--t:'IBM Plex Sans',system-ui,sans-serif;--ar:'IBM Plex Sans Arabic',sans-serif;
--cut:polygon(0 0,calc(100% - 14px) 0,100% 14px,100% 100%,14px 100%,0 calc(100% - 14px))}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 var(--t)}
bdi,[dir=auto]{font-family:var(--t),var(--ar)}
a{color:inherit;text-decoration:none}
.i{width:20px;height:20px;stroke-width:2;flex:none}
.wrap{max-width:1360px;margin:0 auto;padding:0 28px}
.top{background:var(--s1);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:20}
.top .wrap{display:flex;align-items:center;gap:24px;height:60px}
.brand{display:flex;align-items:center;gap:10px;font:800 24px/1 var(--d);text-transform:none;letter-spacing:.2px}
.brand b{width:30px;height:30px;display:grid;place-items:center;background:var(--act);color:var(--act-ink);clip-path:polygon(0 0,100% 0,100% 70%,70% 100%,0 100%);font-size:18px}
nav.main{display:flex;gap:2px;flex:1}
nav.main a{padding:8px 14px;font:600 15px var(--t);color:var(--muted);position:relative}
nav.main a[aria-current]{color:var(--ink)}nav.main a[aria-current]::after{content:'';position:absolute;left:14px;right:14px;bottom:-12px;height:3px;background:var(--act)}
.tools{display:flex;gap:4px}
.tool{position:relative;width:44px;height:44px;display:grid;place-items:center;border-radius:8px;color:var(--ink)}
.tool:hover{background:var(--s2)}
.badge{position:absolute;top:5px;right:4px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--act);color:var(--act-ink);font:700 11px/18px var(--t);text-align:center}
.me{display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px}
.av{width:32px;height:32px;display:grid;place-items:center;background:var(--s3);font:800 16px var(--d);clip-path:var(--cut)}
/* on deck: your next action, always within reach */
.ondeck{background:linear-gradient(90deg,var(--act) 0 6px,var(--s2) 6px);border-bottom:1px solid var(--line)}
.ondeck .wrap{display:flex;align-items:center;gap:16px;min-height:56px;flex-wrap:wrap}
.ondeck .lbl{font:700 13px var(--t);color:var(--act)}
.ondeck .what{font:700 20px var(--d)}
.ondeck .when{color:var(--muted);font-size:14px}
.ondeck .go{margin-left:auto}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 20px;font:700 15px var(--t);border:0;cursor:pointer;clip-path:var(--cut)}
.btn-act{background:var(--act);color:var(--act-ink)}
.btn-ghost{background:var(--s3);color:var(--ink)}
.btn-sm{min-height:40px;padding:0 14px;font-size:14px}
h1,h2,h3{margin:0}
.h{display:flex;align-items:center;gap:12px;margin:0 0 12px}
.h h2{font:800 26px/1 var(--d);letter-spacing:.2px}
.h .rule{flex:1;height:1px;background:var(--line)}
.h a{font-size:13px;font-weight:600;color:var(--muted)}
.page{display:flex;flex-direction:column;gap:40px;padding-top:28px;padding-bottom:64px}
/* stage */
.stage{display:grid;grid-template-columns:minmax(0,2.2fr) minmax(0,1fr);gap:16px}
.screen{position:relative;aspect-ratio:16/9;background:
 repeating-linear-gradient(90deg,rgba(255,255,255,.03) 0 1px,transparent 1px 90px),
 radial-gradient(80% 70% at 50% 40%,#2b5a46,#0a1a14 75%);overflow:hidden;clip-path:var(--cut)}
.screen .pitch{position:absolute;inset:18% 12% 26%;border:2px solid rgba(255,255,255,.18)}
.screen .pitch::after{content:'';position:absolute;left:50%;top:0;bottom:0;border-left:2px solid rgba(255,255,255,.18)}
.scorebug{position:absolute;left:20px;top:20px;display:flex;align-items:stretch;font:800 22px/1 var(--d)}
.scorebug span{padding:9px 12px;background:rgba(9,14,30,.92)}
.scorebug .s{background:var(--ink);color:var(--bg);min-width:64px;text-align:center}
.scorebug .t{background:var(--live);color:var(--live-ink);font-size:14px;display:flex;align-items:center}
.lower{position:absolute;left:20px;right:20px;bottom:20px;display:flex;align-items:flex-end;justify-content:space-between;gap:16px}
.lower .title{background:rgba(9,14,30,.92);padding:12px 16px;border-left:4px solid var(--live)}
.lower .title b{display:block;font:800 26px/1.05 var(--d)}
.lower .title>span:last-child{font-size:13px;color:var(--muted);display:block}
.lower .title .live-tag{margin-bottom:6px}
.playbtn{width:68px;height:68px;display:grid;place-items:center;background:var(--live);color:var(--live-ink);clip-path:var(--cut)}
.playbtn .i{width:28px;height:28px}
.live-tag{display:inline-flex;align-items:center;gap:6px;font:700 12px var(--t);color:var(--live-ink);background:var(--live);padding:4px 8px}
.live-tag .dot{width:7px;height:7px;border-radius:50%;background:currentColor}
.inprog{display:inline-flex;align-items:center;gap:6px;font:600 12px var(--t);color:var(--live)}
.inprog .dot{width:7px;height:7px;border-radius:50%;background:var(--live);animation:p 1.6s infinite}@keyframes p{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.inprog .dot{animation:none}}
.rail{background:var(--s1);display:flex;flex-direction:column;clip-path:var(--cut)}
.rail h3{font:800 20px var(--d);padding:14px 16px;border-bottom:1px solid var(--line)}
.rail ol{list-style:none;margin:0;padding:0}
.rail li{padding:12px 16px;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:3px}
.rail li b{font:700 18px var(--d)}
.rail li span{font-size:13px;color:var(--muted)}
.rail .note{padding:12px 16px;font-size:13px;color:var(--muted);margin-top:auto}
/* multiview */
.mv{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.tile{background:var(--s1);clip-path:var(--cut);display:flex;flex-direction:column}
.tile .meta{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;font-size:12px;color:var(--muted);border-bottom:1px solid var(--line)}
.tile .row{display:flex;align-items:center;gap:10px;padding:10px 12px}
.tile .row .nm{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tile .row .sc{font:800 26px/1 var(--d);font-variant-numeric:tabular-nums}
.tile .row.lose{color:var(--muted)}
.tile .foot{padding:8px 12px 12px;font-size:12px;color:var(--muted)}
.tile.mine{box-shadow:inset 0 3px 0 var(--act)}
.chip{width:22px;height:22px;flex:none;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);background:linear-gradient(135deg,var(--c1) 50%,var(--c2) 50%)}
.cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1fr);gap:24px}
.panel{background:var(--s1);clip-path:var(--cut);padding:16px}
.lb{list-style:none;margin:0;padding:0}
.lb li{display:grid;grid-template-columns:36px minmax(0,1fr) 64px 48px;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--line)}
.lb .pos{font:800 24px var(--d);color:var(--muted)}.lb li:first-child .pos{color:var(--gold)}
.lb .nm{font-weight:600}.lb .nm small{color:var(--muted);font-weight:400;margin-left:6px}
.lb .pts{font:700 20px var(--d);text-align:right}
.lb .mv2{font-size:12px;text-align:right;color:var(--ok)}.lb .mv2.n{color:var(--bad)}
.feed{list-style:none;margin:0;padding:0}
.feed li{display:flex;gap:10px;padding:10px 0;border-bottom:1px solid var(--line);font-size:14px}
.feed li .i{color:var(--muted)}
.comp{display:flex;flex-direction:column;gap:8px}
.comp .tier{font:700 12px var(--t);color:var(--gold);display:flex;gap:6px;align-items:center}.comp .tier .i{width:16px;height:16px}
.comp h3{font:800 30px/1 var(--d)}
.meter{height:6px;background:var(--s3)}.meter i{display:block;height:100%;background:var(--act)}
.reqok{display:flex;gap:8px;font-size:13px;color:var(--ok);align-items:center}
.announce{display:flex;gap:10px;align-items:center;font-size:14px;color:var(--muted)}
.announce .i{color:var(--gold)}
.demo{font-size:12px;color:var(--muted);border-top:1px solid var(--line);padding:20px 0 40px}
.tabbar,.segs,.mobile-action{display:none}
/* match control desk */
.desk-head{background:var(--s1);border-bottom:1px solid var(--line)}
.desk-head .wrap{padding-top:18px;padding-bottom:18px}
.crumb{font-size:13px;color:var(--muted);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.big-bug{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:stretch;margin-top:12px}
.big-bug .team{display:flex;align-items:center;gap:14px;padding:12px 18px;background:var(--s2);font:800 34px/1 var(--d);min-width:0}
.big-bug .team.away{flex-direction:row-reverse;text-align:right}
.big-bug .team .chip{width:36px;height:36px}
.big-bug .agg{background:var(--ink);color:var(--bg);font:800 52px/1 var(--d);display:flex;align-items:center;gap:14px;padding:0 22px;font-variant-numeric:tabular-nums}
.big-bug .agg small{font:700 12px var(--t)}
.big-bug .team .tg{display:none}
.desk{display:grid;grid-template-columns:260px minmax(0,1fr) 360px;gap:16px;padding:20px 0 64px;align-items:start}
.strip{display:flex;flex-direction:column;gap:8px}
.g{background:var(--s1);padding:10px 12px;display:grid;grid-template-columns:22px 1fr auto;gap:2px 8px;align-items:center;clip-path:var(--cut)}
.g .n{font:800 18px var(--d);color:var(--muted);grid-row:span 2}
.g .p{font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.g .sc{font:800 18px var(--d);grid-row:span 2}
.g .st{grid-column:2/4;font-size:12px;color:var(--muted);display:flex;gap:6px;align-items:center}
.g .st .i{width:14px;height:14px}
.g.ok .st{color:var(--ok)}.g.ref .st{color:var(--gold)}
.g.mine{background:var(--s3);box-shadow:inset 4px 0 0 var(--act)}
.console{background:var(--s1);clip-path:var(--cut)}
.console .bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line)}
.console .bar h2{font:800 24px var(--d)}
.timer{font:700 14px var(--t);color:var(--act);display:flex;gap:6px;align-items:center}
.vsline{display:grid;grid-template-columns:1fr auto 1fr;gap:16px;align-items:center;padding:18px}
.vsline .pl{display:flex;flex-direction:column;gap:2px}
.vsline .pl.r{text-align:right;align-items:flex-end}
.vsline .pl b{font:800 30px/1 var(--d)}
.vsline .pl span{font-size:13px;color:var(--muted)}
.vsline .v{font:800 18px var(--d);color:var(--muted)}
.prog{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;padding:0 18px 18px}
.prog div{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--muted)}
.prog div::before{content:'';height:6px;background:var(--s3)}
.prog .done::before{background:var(--ok)}.prog .done{color:var(--ink)}
.prog .now::before{background:var(--act)}.prog .now{color:var(--act);font-weight:600}
.room{margin:0 18px 18px;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;background:var(--s2);border-left:3px solid var(--act)}
.room code{font:800 24px var(--d);letter-spacing:3px}
.room small{display:block;font-size:12px;color:var(--muted)}
.rep{padding:0 18px 18px;display:flex;flex-direction:column;gap:14px}
.rep h3{font:800 20px var(--d)}
.nums{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center}
.num{background:var(--s2);display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;clip-path:var(--cut)}
.num .who{font-size:13px;font-weight:600;padding-left:6px}
.num .ctl{display:flex;align-items:center;gap:6px}
.num button{width:44px;height:44px;background:var(--s3);color:var(--ink);border:0;font:800 22px var(--d);cursor:pointer}
.num output{font:800 40px/1 var(--d);min-width:36px;text-align:center}
.nums .dash{font:800 28px var(--d);color:var(--muted)}
.note{display:flex;gap:8px;font-size:13px;color:var(--muted)}
.drop{display:flex;align-items:center;gap:10px;min-height:46px;padding:0 14px;border:1px dashed var(--line);font-size:14px;color:var(--muted)}
.chat{background:var(--s1);clip-path:var(--cut);display:flex;flex-direction:column;min-height:520px}
.chat .bar{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid var(--line)}
.chat .bar h2{font:800 22px var(--d)}
.lock{display:flex;gap:6px;align-items:center;font-size:12px;color:var(--muted)}
.lock .i{width:14px;height:14px}
.msgs{list-style:none;margin:0;padding:14px 16px;display:flex;flex-direction:column;gap:12px;flex:1}
.m{display:flex;flex-direction:column;gap:2px;max-width:88%}
.m .who{font-size:12px;color:var(--muted)}.m .who b{color:var(--ink);font-weight:600}
.m .who .ref{color:var(--gold);font-weight:700;margin-left:4px}
.m p{margin:0;background:var(--s2);padding:8px 12px;font-size:14px}
.m.me{align-self:flex-end;text-align:right}.m.me p{background:var(--act);color:var(--act-ink)}
.m.refm p{border-left:3px solid var(--gold)}
.compose{display:flex;gap:8px;padding:12px 16px;border-top:1px solid var(--line)}
.compose input{flex:1;min-height:46px;background:var(--s2);border:1px solid var(--line);color:var(--ink);padding:0 12px;font:inherit}
.rules{background:var(--s1);clip-path:var(--cut);padding:14px 16px;margin-top:16px;font-size:13px}
.rules h2{font:800 20px var(--d);margin-bottom:6px}
.rules ul{margin:0;padding-left:18px;color:var(--muted)}
.rules li{margin:4px 0}
:focus-visible{outline:3px solid var(--act);outline-offset:2px}
@media (max-width:1100px){.mv{grid-template-columns:repeat(2,minmax(0,1fr))}.cols{grid-template-columns:1fr 1fr}.desk{grid-template-columns:220px minmax(0,1fr)}.desk .right{grid-column:1/-1}}
@media (max-width:760px){
 .wrap{padding:0 14px}
 nav.main,.me span{display:none}.top .wrap{height:54px;gap:6px}.brand{flex:1;font-size:21px}
 .ondeck .wrap{min-height:52px;gap:2px 10px;padding-top:8px;padding-bottom:8px}.ondeck .what{font-size:17px}.ondeck .go{margin-left:0;width:100%}
 .ondeck .go .btn{width:100%}
 .page{gap:30px;padding-top:18px;padding-bottom:110px}
 .stage{grid-template-columns:minmax(0,1fr)}
 .lower .title b{font-size:19px}.playbtn{width:52px;height:52px}.scorebug{font-size:17px;left:12px;top:12px}.lower{left:12px;right:12px;bottom:12px}
 .mv{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
 .tile .row .sc{font-size:22px}.tile .row{padding:8px 10px;gap:8px}
 .cols{grid-template-columns:minmax(0,1fr)}
 .tabbar{display:grid;grid-template-columns:repeat(5,1fr);position:fixed;left:0;right:0;bottom:0;background:var(--s1);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom);z-index:30}
 .tabbar a{min-height:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:600 11px var(--t);color:var(--muted);position:relative}
 .tabbar a[aria-current]{color:var(--ink)}.tabbar a[aria-current] .i{color:var(--act)}
 .tabbar .badge{top:5px;right:calc(50% - 22px)}
 .desk-head{position:sticky;top:54px;z-index:18}
 .desk-head .wrap{padding-top:8px;padding-bottom:10px}
 .crumb .long{display:none}
 .big-bug{margin-top:6px}.big-bug .team{font-size:22px;padding:8px 10px;gap:8px}.big-bug .team .chip{width:24px;height:24px}
 .big-bug .team .full{display:none}.big-bug .team .tg{display:inline}
 .big-bug .agg{font-size:36px;padding:0 14px;gap:8px}
 .segs{display:grid;grid-template-columns:repeat(4,1fr);background:var(--bg);position:sticky;top:var(--hh2,150px);z-index:17;border-bottom:1px solid var(--line)}
 .segs a{min-height:48px;display:flex;align-items:center;justify-content:center;gap:6px;font:600 14px var(--t);color:var(--muted)}
 .segs a[aria-selected=true]{color:var(--ink);box-shadow:inset 0 -3px 0 var(--act)}
 .segs .badge{position:static}
 .desk{display:block;padding:14px 0 150px}
 [data-pane]{display:none!important}[data-pane].on{display:flex!important}
 .console[data-pane].on{display:block!important}
 .strip.on{display:flex!important}
 .chat{min-height:calc(100vh - 330px)}
 .vsline{padding:14px}.vsline .pl b{font-size:22px}
 .prog{padding:0 14px 14px}.prog div{font-size:11px}
 .room,.rep{margin-left:14px;margin-right:14px}.rep{padding:0 0 14px}
 .nums{grid-template-columns:minmax(0,1fr)}.nums .dash{display:none}
 .mobile-action{display:flex;gap:10px;position:fixed;left:0;right:0;bottom:calc(58px + env(safe-area-inset-bottom));padding:10px 14px;background:var(--s1);border-top:1px solid var(--line);z-index:29}
 .mobile-action .btn{flex:1}
}
"""


def chip(tag):
    c = CLANS[tag]
    return f'<span class="chip" style="--c1:{c["c1"]};--c2:{c["c2"]}" aria-hidden="true"></span>'


def shell(title, body, current):
    fonts = "".join(f'<link rel="stylesheet" href="../../node_modules/@fontsource/{f}">' for f in FONTS)
    nav = [("Home", "house", "home.html"), ("Competitions", "trophy", "#"), ("My Matches", "swords", "match.html"),
           ("Community", "users", "#"), ("Profile", "circle-user", "#")]
    top = "".join(f'<a href="{h}"{" aria-current=page" if n == current else ""}>{n}</a>' for n, _, h in nav)
    tab = "".join(f'<a href="{h}"{" aria-current=page" if n == current else ""}>{icon(i)}{n}' + ('<span class="badge">1</span>' if n == "My Matches" else "") + "</a>" for n, i, h in nav)
    return f"""<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>{title} · Direction B, Broadcast</title>
{fonts}<style>{CSS}</style></head><body>
<header class="top"><div class="wrap"><a class="brand" href="home.html"><b>e</b>eFootball Platform</a>
<nav class="main" aria-label="Main">{top}</nav>
<div class="tools"><a class="tool" href="#" aria-label="Notifications, 3 unread">{icon('bell')}<span class="badge">3</span></a>
<a class="tool" href="#" aria-label="Messages, 2 unread">{icon('message-circle')}<span class="badge">2</span></a></div>
<div class="me"><span class="av">R</span><span>Rami_Fx</span></div></div></header>
{body}<nav class="tabbar" aria-label="Main">{tab}</nav></body></html>"""


def home():
    qmap = {q["id"]: q for q in QUARTERS}
    tiles = ""
    for q in sorted(QUARTERS, key=lambda q: q["time"]):
        h, a = q["score"]
        st = {"broadcast": '<span class="live-tag"><span class="dot"></span>On air</span>',
              "live": '<span class="inprog"><span class="dot"></span>In progress</span>',
              "upcoming": f'<span>{q["time"]} UTC</span>', "done": "<span>Full time</span>"}[q["state"]]
        sc = lambda v: v if q["state"] != "upcoming" else "–"
        tiles += f"""<a class="tile{' mine' if q['id'] == 'QF2' else ''}" href="{'match.html' if q['id'] == 'QF2' else '#'}"><div class="meta"><span>{q['id']}, best of 5</span>{st}</div>
<div class="row{' lose' if q['state'] == 'done' and h < a else ''}">{chip(q['home'])}<span class="nm"><bdi>{CLANS[q['home']]['name']}</bdi></span><span class="sc">{sc(h)}</span></div>
<div class="row{' lose' if q['state'] == 'done' and a < h else ''}">{chip(q['away'])}<span class="nm"><bdi>{CLANS[q['away']]['name']}</bdi></span><span class="sc">{sc(a)}</span></div>
<div class="foot">{'Your clan. ' if q['id'] == 'QF2' else ''}{q['game']}</div></a>"""
    rail = "".join(f'<li><b><bdi>{u["home"]}</bdi> v <bdi>{u["away"]}</bdi></b><span>{u["comp"]}, {u["stage"]}. {u["time"]} UTC</span></li>' for u in UPCOMING)
    lb = "".join(f'<li><span class="pos">{p}</span><span class="nm">{n}<small>{c}</small></span><span class="pts">{pts}</span><span class="mv2{" n" if mv.startswith("-") else ""}">{mv}</span></li>' for p, n, c, pts, mv in RANKING)
    feed = "".join(f'<li>{icon("radio-tower")}<span>{a}</span></li>' for a in ACTIVITY)
    res = "".join(f'<li>{icon("flag")}<span><b>{r["home"]} {r["score"][0]}–{r["score"][1]} {r["away"]}</b><br><span style="color:var(--muted);font-size:12px">{r["comp"]}, {r["stage"]}</span></span></li>' for r in RESULTS)
    live_ind = "".join(f'<li>{icon("activity")}<span><b>{m["home"]} {m["score"][0]}–{m["score"][1]} {m["away"]}</b><br><span style="color:var(--muted);font-size:12px">{m["comp"]}, {m["stage"]}. {m["min"]}</span></span></li>' for m in LIVE if m["stage"] != "QF2")
    comps = "".join(f'<a class="panel comp" href="#"><span class="tier">{icon("award")}{f["tier"]}</span><h3>{f["name"]}</h3><b>{f["stage"]}</b><span style="color:var(--muted);font-size:13px">{f["detail"]}</span></a>' for f in FEATURED)
    filled, total = OPEN_REG["places"]
    body = f"""
<div class="ondeck"><div class="wrap"><span class="lbl">Your turn</span><span class="what">Game 4: Rami_Fx v Badr_Atlas</span><span class="when">Room ready. Report by 21:55 UTC</span>
<span class="go"><a class="btn btn-act btn-sm" href="match.html">{icon('door-open')}Open match room</a></span></div></div>
<main class="wrap page">
<p class="announce">{icon('megaphone')}{ANNOUNCEMENT}</p>
<section aria-labelledby="st"><div class="h"><h2 id="st">On air</h2><span class="rule"></span><a href="#">Broadcast schedule</a></div>
<div class="stage"><a class="screen" href="#" aria-label="Watch {BROADCAST['title']}"><div class="pitch"></div>
<div class="scorebug"><span>PHR</span><span class="s">{BROADCAST['score'][0]} – {BROADCAST['score'][1]}</span><span>DSH</span><span class="t">G4</span></div>
<div class="lower"><div class="title"><span class="live-tag"><span class="dot"></span>Live</span><b>{BROADCAST['title']}</b><span>{BROADCAST['comp']}. {BROADCAST['caster']}. {BROADCAST['viewers']:,} watching</span></div><span class="playbtn">{icon('play')}</span></div></a>
<aside class="rail" aria-labelledby="nx"><h3 id="nx">Next on air</h3><ol><li><b>QF3: Cedars United v <bdi>صقور الشام</bdi></b><span>Arab Clan Cup. 22:15 UTC</span></li><li><b>Final: Weekend Open #11 replay</b><span>Replay available</span></li></ol>
<p class="note">Only matches the platform chooses are broadcast. Others show live scores.</p></aside></div></section>
<section aria-labelledby="qf"><div class="h"><h2 id="qf">Quarter-finals, Arab Clan Cup</h2><span class="rule"></span><a href="#">Bracket</a></div><div class="mv">{tiles}</div></section>
<section aria-labelledby="oc"><div class="h"><h2 id="oc">Official competitions</h2><span class="rule"></span><a href="#">All</a></div>
<div class="cols">{comps}<div class="panel comp"><span class="tier" style="color:var(--act)">{icon('badge-check')}{OPEN_REG['tier']}: {OPEN_REG['organizer']}</span><h3>{OPEN_REG['name']}</h3><span style="font-size:13px;color:var(--muted)">{OPEN_REG['format']}</span>
<div class="meter" role="img" aria-label="{filled} of {total} places"><i style="width:{filled/total*100:.0f}%"></i></div><span style="font-size:13px">{filled} of {total} places. Closes {OPEN_REG['closes']}</span>
<span class="reqok">{icon('shield-check')}Verified Game ID required. Yours is verified.</span><a class="btn btn-ghost btn-sm" href="#" style="align-self:flex-start">Register</a></div></div></section>
<div class="cols">
<section class="panel" aria-labelledby="lb"><div class="h"><h2 id="lb">Leaderboard</h2><span class="rule"></span></div><ol class="lb">{lb}</ol></section>
<section class="panel" aria-labelledby="sc"><div class="h"><h2 id="sc">Scores</h2><span class="rule"></span></div><ul class="feed">{live_ind}{res}</ul></section>
<section class="panel" aria-labelledby="cm"><div class="h"><h2 id="cm">Community</h2><span class="rule"></span></div><ul class="feed">{feed}</ul></section>
</div>
<p class="demo">{DEMO_NOTE}</p></main>"""
    return shell("Home", body, "Home")


def match():
    s = SERIES
    strip = ""
    for g in s["games"]:
        if g["score"]:
            sc = f'{g["score"][0]}–{g["score"][1]}'
            ref = "dispute" in g["note"]
            cls, st = ("ref", f'{icon("gavel")}Referee decision') if ref else ("ok", f'{icon("check")}Confirmed')
        elif g["state"] == "yours":
            sc, cls, st = "Now", "mine", f'{icon("circle-dot")}Your game'
        else:
            sc, cls, st = "–", "", "If needed"
        strip += f'<li class="g {cls}"><span class="n">{g["n"]}</span><span class="p">{g["home"]}</span><span class="sc">{sc}</span><span class="p">{g["away"]}</span><span class="st">{st}</span></li>'
    prog = "".join(f'<div class="{st}">{n}</div>' for n, st in YOUR_GAME["steps"])
    msgs = ""
    for m in CHAT:
        cls = "me" if m["role"] == "You" else ("refm" if m["role"] == "Referee" else "")
        role = '<span class="ref">Referee</span>' if m["role"] == "Referee" else ""
        msgs += f'<li class="m {cls}"><span class="who"><b>{m["who"]}</b>{role} {m["t"]}</span><p dir="auto">{m["text"]}</p></li>'
    body = f"""
<div class="desk-head"><div class="wrap"><div class="crumb">{icon('trophy')}{s['competition']} <span>/</span> {s['stage']} <span class="long">/ {s['format']}. Referee {s['referee']}</span></div>
<div class="big-bug" aria-label="Nile Knights 2, Atlas Lions 1"><div class="team">{chip('NKN')}<span class="full"><bdi>{CLANS['NKN']['name']}</bdi></span><span class="tg">NKN</span></div>
<div class="agg"><span>2</span><small>SERIES</small><span>1</span></div><div class="team away">{chip('ATL')}<span class="full">Atlas Lions</span><span class="tg">ATL</span></div></div></div></div>
<nav class="segs" role="tablist" aria-label="Match room"><a href="#game" role="tab" data-tab="game" aria-selected="true">Your game</a><a href="#chat" role="tab" data-tab="chat" aria-selected="false">Chat<span class="badge">2</span></a><a href="#series" role="tab" data-tab="series" aria-selected="false">Series</a><a href="#rules" role="tab" data-tab="rules" aria-selected="false">Rules</a></nav>
<main class="wrap desk">
<ol class="strip" data-pane="series" aria-label="Series games" style="list-style:none;margin:0;padding:0">{strip}</ol>
<section class="console on" data-pane="game" aria-labelledby="yg">
<div class="bar"><h2 id="yg">Game 4 of 5</h2><span class="timer">{icon('timer')}Report by {YOUR_GAME['deadline']}</span></div>
<div class="vsline"><div class="pl"><b>Rami_Fx</b><span>You. Nile Knights</span></div><span class="v">v</span><div class="pl r"><b>Badr_Atlas</b><span>Atlas Lions. {YOUR_GAME['opp_record']}</span></div></div>
<div class="prog" aria-label="Progress: step 3 of 5, play">{prog}</div>
<div class="room"><div><small>Room code. {YOUR_GAME['room_host']}</small><code aria-label="hidden">•••• ••••</code></div><button class="btn btn-ghost btn-sm" type="button">{icon('eye')}Show</button></div>
<form class="rep" aria-labelledby="rp"><h3 id="rp">Report the result</h3>
<div class="nums"><div class="num"><span class="who">Rami_Fx (you)</span><span class="ctl"><button type="button" aria-label="Your goals minus">−</button><output>0</output><button type="button" aria-label="Your goals plus">+</button></span></div><span class="dash">–</span>
<div class="num"><span class="who">Badr_Atlas</span><span class="ctl"><button type="button" aria-label="Opponent goals minus">−</button><output>0</output><button type="button" aria-label="Opponent goals plus">+</button></span></div></div>
<p class="note">{icon('eye-off')}Your report stays hidden until Badr sends his. Different scores open a private case with the referee. Nothing counts until it's settled, and silence is never a win.</p>
<label class="drop">{icon('image-plus')}Attach the final-score screen (optional)</label>
<button class="btn btn-act" type="button">{icon('send')}Send report</button></form></section>
<div class="right"><section class="chat" data-pane="chat" aria-labelledby="ch"><div class="bar"><h2 id="ch">Match chat</h2><span class="lock">{icon('lock')}You, Badr, referee</span></div>
<ol class="msgs">{msgs}</ol><form class="compose"><input aria-label="Message" placeholder="Message"><button class="btn btn-act btn-sm" type="button" aria-label="Send">{icon('send')}</button></form></section>
<section class="rules" data-pane="rules" aria-labelledby="ru"><h2 id="ru">Rules</h2><ul><li>{s['rules_version']}</li><li>Matching reports confirm a game.</li><li>Different reports open a private case.</li><li>No-show after 10 minutes: tell the referee here.</li></ul></section></div>
</main><p class="wrap demo">{DEMO_NOTE}</p>
<div class="mobile-action"><a class="btn btn-ghost" href="#chat" data-tab="chat">{icon('message-circle')}Chat</a><a class="btn btn-act" href="#game" data-tab="game">{icon('send')}Report result</a></div>
{TAB_JS.replace("document.querySelector('.mhead')", "document.querySelector('.desk-head')").replace("'--hh'", "'--hh2'").replace("h.offsetHeight", "h.offsetHeight+54")}"""
    return shell("Match room", body, "My Matches")
