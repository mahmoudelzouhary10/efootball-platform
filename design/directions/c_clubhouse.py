"""Direction C — Clubhouse. The platform as the place your clan lives: conversations first,
like a messaging app, with the match as a living thread. Cool light surfaces, a deep teal for
the clan's own space, tangerine only for live and for 'your move'. Wide, friendly type."""
from data import (ACTIVITY, ANNOUNCEMENT, BROADCAST, CHAT, CLANS, DEMO_NOTE, FEATURED, LIVE,
                  OPEN_REG, QUARTERS, RANKING, RESULTS, SERIES, UPCOMING, YOUR_GAME, icon)

FONTS_V = ["archivo/wdth.css"]
FONTS = ["ibm-plex-sans-arabic/500.css"]

CSS = r"""
:root{--bg:#eceff3;--s:#ffffff;--s2:#f5f7f9;--ink:#141821;--muted:#5a6372;--line:#dde2e8;--teal:#0d6e6e;--teal-2:#d9efee;
--tan:#ff6a1a;--tan-ink:#3a1500;--tan-2:#ffe9dc;--ok:#1d8a4f;--ok-2:#ddf3e6;--gold:#8a6a10;--gold-2:#f7eccb;--r:18px;
--t:'Archivo Variable',system-ui,sans-serif;--ar:'IBM Plex Sans Arabic',sans-serif}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 var(--t);font-stretch:100%}
bdi,[dir=auto]{font-family:var(--t),var(--ar)}
a{color:inherit;text-decoration:none}
.i{width:20px;height:20px;stroke-width:2;flex:none}
.wide{font-stretch:125%;letter-spacing:-.01em}
h1,h2,h3{margin:0}
.app{display:grid;grid-template-columns:240px minmax(0,1fr) 340px;min-height:100vh}
.side{background:var(--ink);color:#e9edf3;padding:18px 14px;display:flex;flex-direction:column;gap:20px;min-height:100vh}
.brand{display:flex;align-items:center;gap:10px;font:800 19px/1 var(--t);font-stretch:125%;padding:4px 8px}
.brand b{width:34px;height:34px;border-radius:12px;background:var(--tan);color:var(--tan-ink);display:grid;place-items:center}
.nav{display:flex;flex-direction:column;gap:2px}
.nav a{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 12px;border-radius:12px;font-weight:600;color:#b9c2d0;position:relative}
.nav a[aria-current]{background:#262c38;color:#fff}
.nav .count{margin-left:auto;min-width:22px;height:22px;border-radius:11px;background:var(--tan);color:var(--tan-ink);font-size:12px;font-weight:700;display:grid;place-items:center;padding:0 6px}
.side h4{margin:6px 12px 0;font-size:12px;font-weight:700;color:#8792a4}
.clanlink{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:12px;background:#1f2430}
.clanlink small{display:block;color:#8792a4;font-size:12px}
.crest{width:var(--s,36px);height:var(--s,36px);border-radius:30%;flex:none;background:linear-gradient(150deg,var(--c1) 0 55%,var(--c2) 55%);box-shadow:inset 0 0 0 2px rgba(255,255,255,.6)}
.mainc{padding:22px 28px 60px;display:flex;flex-direction:column;gap:22px;min-width:0}
.topline{display:flex;align-items:center;gap:12px}
.topline h1{font-size:28px;font-weight:800;font-stretch:125%;flex:1}
.search{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;background:var(--s);border-radius:14px;color:var(--muted);min-width:260px}
.round{width:44px;height:44px;border-radius:14px;background:var(--s);display:grid;place-items:center;position:relative}
.badge{position:absolute;top:4px;right:4px;min-width:18px;height:18px;border-radius:9px;background:var(--tan);color:var(--tan-ink);font:700 11px/18px var(--t);text-align:center;padding:0 5px}
.card{background:var(--s);border-radius:var(--r);padding:18px}
.sh{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.sh h2{font-size:18px;font-weight:800;font-stretch:125%}
.sh a{font-size:13px;font-weight:600;color:var(--teal)}
/* next */
.next{background:var(--teal);color:#fff;border-radius:24px;padding:22px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:18px;align-items:center}
.next .lbl{display:inline-flex;align-items:center;gap:6px;background:var(--tan);color:var(--tan-ink);font-weight:700;font-size:13px;padding:4px 10px;border-radius:999px}
.next h2{font-size:30px;font-weight:800;font-stretch:125%;line-height:1.05;margin:10px 0 6px}
.next p{margin:0;color:#cde9e8}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 20px;border-radius:14px;border:0;font:700 15px var(--t);cursor:pointer}
.btn-tan{background:var(--tan);color:var(--tan-ink)}
.btn-white{background:#fff;color:var(--teal)}
.btn-soft{background:var(--s2);color:var(--ink)}
.btn-teal{background:var(--teal);color:#fff}
.btn-sm{min-height:40px;font-size:14px;padding:0 14px;border-radius:12px}
/* live row */
.liverow{display:flex;gap:12px;overflow-x:auto;padding-bottom:4px;scrollbar-width:none}
.lv{flex:0 0 auto;min-width:220px;background:var(--s);border-radius:var(--r);padding:12px 14px;display:flex;flex-direction:column;gap:8px;border:2px solid transparent}
.lv.cast{border-color:var(--tan)}
.lv .st{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--muted)}
.lv .st.on{color:var(--tan)}
.lv .st .dot{width:8px;height:8px;border-radius:50%;background:currentColor}
.lv .row{display:flex;align-items:center;gap:8px;font-weight:600}
.lv .row .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lv .row b{font-size:20px;font-weight:800;font-stretch:125%;font-variant-numeric:tabular-nums}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.compc{display:flex;flex-direction:column;gap:6px}
.pill{align-self:flex-start;display:inline-flex;gap:6px;align-items:center;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px}
.p-gold{background:var(--gold-2);color:var(--gold)}.p-teal{background:var(--teal-2);color:var(--teal)}.p-ok{background:var(--ok-2);color:var(--ok)}.p-tan{background:var(--tan-2);color:#a53d00}
.pill .i{width:14px;height:14px}
.compc h3{font-size:22px;font-weight:800;font-stretch:125%}
.meter{height:8px;border-radius:4px;background:var(--s2);overflow:hidden}.meter i{display:block;height:100%;background:var(--teal)}
.feed{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.feed li{display:flex;gap:12px;padding:12px 0;border-top:1px solid var(--line)}
.feed li:first-child{border-top:0}
.feed .ic{width:36px;height:36px;border-radius:12px;background:var(--s2);display:grid;place-items:center;flex:none;color:var(--teal)}
.feed small{color:var(--muted);display:block}
.lb{list-style:none;margin:0;padding:0}
.lb li{display:grid;grid-template-columns:28px minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--line)}
.lb li:first-child{border-top:0}
.lb .pos{font-weight:800;font-stretch:125%;color:var(--muted)}
.lb .pts{font-weight:800;font-variant-numeric:tabular-nums}
.lb .mv{font-size:12px;font-weight:700;color:var(--ok)}.lb .mv.n{color:#c0392b}
.rightc{background:var(--s);border-left:1px solid var(--line);padding:22px 18px;display:flex;flex-direction:column;gap:18px;min-height:100vh}
.conv{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.conv a{display:flex;gap:12px;align-items:center;padding:10px;border-radius:14px}
.conv a:hover{background:var(--s2)}
.conv .av{width:42px;height:42px;border-radius:14px;flex:none;display:grid;place-items:center;font-weight:800;background:var(--s2);color:var(--teal)}
.conv .t{flex:1;min-width:0}
.conv .t b{display:block;font-size:14px}
.conv .t span{display:block;font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.conv .u{min-width:22px;height:22px;border-radius:11px;background:var(--tan);color:var(--tan-ink);font-size:12px;font-weight:700;display:grid;place-items:center;padding:0 6px}
.conv .lock{color:var(--muted)}
.ann{display:flex;gap:10px;background:var(--gold-2);color:#5a4507;border-radius:14px;padding:12px 14px;font-size:14px}
.demo{font-size:12px;color:var(--muted)}
.mtop,.mnav,.mbar,.sheetwrap{display:none}
/* match thread */
.thread{display:flex;flex-direction:column;background:var(--s);border-radius:var(--r);min-height:70vh}
.pin{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:12px;padding:16px 18px;border-bottom:1px solid var(--line)}
.pin .tm{display:flex;align-items:center;gap:10px;font-weight:800;font-stretch:125%;font-size:20px;min-width:0}
.pin .tm.r{flex-direction:row-reverse;text-align:right}
.pin .tm span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pin .tm .tag{display:none}
.rep-m{display:none}
.pin .agg{font-size:40px;font-weight:800;font-stretch:125%;font-variant-numeric:tabular-nums;text-align:center;line-height:1}
.pin .agg small{display:block;font-size:12px;font-weight:600;color:var(--muted);font-stretch:100%}
.privacy{display:flex;gap:8px;align-items:center;justify-content:center;font-size:12px;color:var(--muted);padding:8px;border-bottom:1px solid var(--line)}
.privacy .i{width:14px;height:14px}
.msgs{list-style:none;margin:0;padding:18px;display:flex;flex-direction:column;gap:14px;flex:1}
.ev{align-self:center;display:flex;gap:8px;align-items:center;font-size:13px;color:var(--muted);background:var(--s2);border-radius:999px;padding:6px 14px}
.ev .i{width:16px;height:16px}
.ev.ok{background:var(--ok-2);color:var(--ok)}.ev.ref{background:var(--gold-2);color:var(--gold)}
.mm{display:flex;gap:10px;max-width:78%}
.mm .av{width:36px;height:36px;border-radius:12px;background:var(--s2);display:grid;place-items:center;font-weight:800;flex:none;font-size:14px}
.mm .who{font-size:12px;color:var(--muted)}.mm .who b{color:var(--ink)}
.mm .who .role{background:var(--gold-2);color:var(--gold);font-weight:700;border-radius:6px;padding:1px 6px;margin-left:4px}
.mm p{margin:3px 0 0;background:var(--s2);border-radius:4px 16px 16px 16px;padding:10px 14px}
.mm.me{align-self:flex-end;flex-direction:row-reverse}.mm.me p{background:var(--teal);color:#fff;border-radius:16px 4px 16px 16px}.mm.me .who{text-align:right}
.actioncard{align-self:stretch;border:2px solid var(--tan);border-radius:var(--r);padding:16px;display:flex;flex-direction:column;gap:10px;background:#fff8f3}
.actioncard h3{font-size:18px;font-weight:800;font-stretch:125%}
.actioncard .row{display:flex;gap:10px;flex-wrap:wrap}
.room{display:flex;justify-content:space-between;align-items:center;gap:10px;background:#fff;border-radius:14px;padding:10px 12px}
.room code{font-size:22px;font-weight:800;letter-spacing:3px;font-stretch:125%}
.compose{display:flex;gap:8px;padding:14px 18px;border-top:1px solid var(--line)}
.compose input{flex:1;min-width:0;min-height:48px;border:0;background:var(--s2);border-radius:14px;padding:0 14px;font:inherit}
.panel{display:flex;flex-direction:column;gap:14px}
.steps{display:flex;flex-direction:column;gap:0;list-style:none;margin:0;padding:0}
.steps li{display:flex;align-items:center;gap:10px;min-height:38px;font-size:14px;color:var(--muted);position:relative}
.steps li::before{content:'';width:14px;height:14px;border-radius:50%;border:2px solid var(--line);background:#fff;flex:none}
.steps li.st-done{color:var(--ink)}.steps li.st-done::before{background:var(--ok);border-color:var(--ok)}
.steps li.st-now{color:var(--ink);font-weight:700}.steps li.st-now::before{border-color:var(--tan);box-shadow:0 0 0 4px var(--tan-2)}
.score{display:flex;flex-direction:column;gap:10px}
.sc{display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--s2);border-radius:16px;padding:8px 8px 8px 14px}
.sc .w{font-weight:600;font-size:14px}
.sc .ctl{display:flex;align-items:center;gap:6px}
.sc button{width:44px;height:44px;border-radius:12px;border:0;background:#fff;font:800 20px var(--t);cursor:pointer}
.sc output{min-width:40px;text-align:center;font-size:34px;font-weight:800;font-stretch:125%}
.hint{font-size:13px;color:var(--muted);display:flex;gap:8px}
.attach{display:flex;align-items:center;gap:8px;min-height:48px;padding:0 14px;border:2px dashed var(--line);border-radius:14px;color:var(--muted);font-size:14px}
.games{list-style:none;margin:0;padding:0}
.games li{display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:2px 10px;padding:10px 0;border-top:1px solid var(--line);align-items:center}
.games li:first-child{border-top:0}
.games .n{grid-row:span 2;font-weight:800;color:var(--muted)}
.games .p{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.games .s{grid-row:span 2;font-weight:800;font-stretch:125%;font-size:18px}
.games .st{font-size:12px;color:var(--muted)}
.games li.mine{background:var(--tan-2);border-radius:12px;padding-left:8px;padding-right:8px}
:focus-visible{outline:3px solid var(--tan);outline-offset:2px}
@media (max-width:1180px){.app{grid-template-columns:84px minmax(0,1fr) 300px}.side .brand span,.nav a span,.side h4,.clanlink div{display:none}.nav .count{position:absolute;top:2px;right:6px}}
@media (max-width:820px){
 .app{display:block}.side,.rightc{display:none}
 .mtop{display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--bg);position:sticky;top:0;z-index:20}
 .mtop .brand{flex:1;padding:0;font-size:18px}
 .mainc{padding:6px 14px 120px;gap:18px}.topline{display:none}
 .next{grid-template-columns:1fr;padding:18px;border-radius:22px}.next h2{font-size:24px}.next .btn{width:100%}
 .two{grid-template-columns:minmax(0,1fr)}
 .mnav{display:grid;grid-template-columns:repeat(5,1fr);position:fixed;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));background:var(--ink);border-radius:22px;padding:6px;z-index:30}
 .mnav a{min-height:54px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;font-weight:600;color:#aab4c3;border-radius:16px;position:relative}
 .mnav a[aria-current]{background:#262c38;color:#fff}
 .mnav .badge{top:4px;right:calc(50% - 24px)}
 .conv-m{display:block}
 .thread{border-radius:0;margin:0 -14px;min-height:auto}
 .pin{position:sticky;top:64px;background:var(--s);z-index:15;padding:10px 14px}.pin .tm{font-size:16px;gap:6px}.pin .tm .crest{--s:28px!important}.pin .agg{font-size:30px}
 .pin .tm .full{display:none}.pin .tm .tag{display:inline}
 .mm{max-width:88%}
 .panel{display:none}
 .compose{position:fixed;left:0;right:0;bottom:calc(84px + env(safe-area-inset-bottom));background:var(--s);z-index:25;padding:10px 14px}
 .rep-m{display:inline-flex}
 .matchpage .mainc{padding-bottom:170px}
 .sheetwrap.open{display:block;position:fixed;inset:0;background:rgba(20,24,33,.5);z-index:40}
 .sheet{position:absolute;left:0;right:0;bottom:0;background:var(--s);border-radius:24px 24px 0 0;padding:10px 18px calc(18px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:14px;max-height:88vh;overflow:auto}
 .sheet .grab{width:44px;height:5px;border-radius:3px;background:var(--line);align-self:center}
 .sheet h2{font-size:22px;font-weight:800;font-stretch:125%}
}
"""


def crest(tag, s=36):
    c = CLANS[tag]
    return f'<span class="crest" style="--c1:{c["c1"]};--c2:{c["c2"]};--s:{s}px" aria-hidden="true"></span>'


CONVS = [
    ("NK", "QF2 match room", "Badr_Atlas: يلا بالتوفيق 👊", 2, True),
    ("فر", "فرسان النيل, clan chat", "Karim_10: Good luck Rami, we need this one", 5, False),
    ("AC", "Arab Clan Cup", "Organizer: QF3 check-in opens 21:45", 0, False),
    ("SM", "Salma.M", "Referee. Case A-104 decision posted", 0, True),
    ("GL", "Global chat", "Faisal_7: who's watching QF1?", 0, False),
]


def conversations():
    out = ""
    for av, name, last, unread, private in CONVS:
        u = f'<span class="u" aria-label="{unread} unread">{unread}</span>' if unread else (f'<span class="lock" aria-label="private">{icon("lock")}</span>' if private else "")
        out += f'<li><a href="{"match.html" if "QF2" in name else "#"}"><span class="av"><bdi>{av}</bdi></span><span class="t"><b><bdi>{name}</bdi></b><span dir="auto">{last}</span></span>{u}</a></li>'
    return out


def shell(title, main, right, current, page_cls="", extra=""):
    fv = "".join(f'<link rel="stylesheet" href="../../node_modules/@fontsource-variable/{f}">' for f in FONTS_V)
    f = "".join(f'<link rel="stylesheet" href="../../node_modules/@fontsource/{x}">' for x in FONTS)
    items = [("Home", "house", "home.html", 0), ("Competitions", "trophy", "#", 0), ("My Matches", "swords", "match.html", 1),
             ("Community", "messages-square", "#", 7), ("Profile", "circle-user", "#", 0)]
    nav = "".join(f'<a href="{h}"{" aria-current=page" if n == current else ""}>{icon(i)}<span>{n}</span>' + (f'<span class="count">{c}</span>' if c else "") + "</a>" for n, i, h, c in items)
    mnav = "".join(f'<a href="{h}"{" aria-current=page" if n == current else ""}>{icon(i)}{n}' + (f'<span class="badge">{c}</span>' if c else "") + "</a>" for n, i, h, c in items)
    return f"""<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>{title} · Direction C, Clubhouse</title>
{fv}{f}<style>{CSS}</style></head><body class="{page_cls}">
<header class="mtop"><a class="brand" href="home.html"><b>e</b>eFootball</a><a class="round" href="#" aria-label="Search">{icon('search')}</a><a class="round" href="#" aria-label="Notifications, 3 unread">{icon('bell')}<span class="badge">3</span></a></header>
<div class="app"><aside class="side"><a class="brand" href="home.html"><b>e</b><span>eFootball Platform</span></a><nav class="nav" aria-label="Main">{nav}</nav>
<h4>Your clan</h4><a class="clanlink" href="#">{crest('NKN',32)}<div><bdi>{CLANS['NKN']['name']}</bdi><small>Leader: Karim_10. 24 members</small></div></a></aside>
<main class="mainc">{main}</main><aside class="rightc">{right}</aside></div>
<nav class="mnav" aria-label="Main">{mnav}</nav>{extra}</body></html>"""


def right_col():
    return f"""<div class="sh"><h2>Messages</h2><a href="#">All</a></div><ul class="conv">{conversations()}</ul>
<div class="ann">{icon('megaphone')}<span>{ANNOUNCEMENT}</span></div>"""


def home():
    lv = f"""<a class="lv cast" href="#"><span class="st on"><span class="dot"></span>Live broadcast. {BROADCAST['viewers']:,} watching</span>
<span class="row">{crest('PHR',24)}<span class="n">Pharaohs FC</span><b>2</b></span><span class="row">{crest('DSH',24)}<span class="n">Desert Hawks</span><b>1</b></span></a>"""
    lv += f"""<a class="lv" href="match.html"><span class="st on"><span class="dot"></span>In progress. Your clan</span>
<span class="row">{crest('NKN',24)}<span class="n"><bdi>{CLANS['NKN']['name']}</bdi></span><b>2</b></span><span class="row">{crest('ATL',24)}<span class="n">Atlas Lions</span><b>1</b></span></a>"""
    for m in LIVE:
        if m["stage"] == "QF2":
            continue
        lv += f'<a class="lv" href="#"><span class="st on"><span class="dot"></span>In progress. {m["comp"]}</span><span class="row"><span class="n">{m["home"]}</span><b>{m["score"][0]}</b></span><span class="row"><span class="n">{m["away"]}</span><b>{m["score"][1]}</b></span></a>'
    for u in UPCOMING:
        lv += f'<a class="lv" href="#"><span class="st">{icon("clock")}{u["time"]} UTC. {u["stage"]}</span><span class="row"><span class="n"><bdi>{u["home"]}</bdi></span></span><span class="row"><span class="n"><bdi>{u["away"]}</bdi></span></span></a>'
    comps = "".join(f'<a class="card compc" href="#"><span class="pill p-gold">{icon("award")}{f["tier"]}</span><h3>{f["name"]}</h3><b>{f["stage"]}</b><span style="color:var(--muted);font-size:13px">{f["detail"]}</span></a>' for f in FEATURED)
    filled, total = OPEN_REG["places"]
    lb = "".join(f'<li><span class="pos">{p}</span><span><b>{n}</b> <span style="color:var(--muted);font-size:12px">{c}</span></span><span class="pts">{pts}</span><span class="mv{" n" if mv.startswith("-") else ""}">{mv}</span></li>' for p, n, c, pts, mv in RANKING)
    feed = "".join(f'<li><span class="ic">{icon("flag")}</span><span><b>{r["home"]} {r["score"][0]}–{r["score"][1]} {r["away"]}</b><small>{r["comp"]}, {r["stage"]}</small></span></li>' for r in RESULTS)
    feed += "".join(f'<li><span class="ic">{icon("users")}</span><span>{a}</span></li>' for a in ACTIVITY)
    main = f"""<div class="topline"><h1>Good evening, Rami</h1><label class="search">{icon('search')}Search players, clans, competitions</label><a class="round" href="#" aria-label="Notifications, 3 unread">{icon('bell')}<span class="badge">3</span></a></div>
<section class="next" aria-labelledby="nx"><div><span class="lbl">{icon('zap')}Your move</span><h2 id="nx">Game 4 v Badr_Atlas</h2><p>Arab Clan Cup QF2. Your clan leads 2–1. Room ready, report by 21:55 UTC.</p></div>
<a class="btn btn-tan" href="match.html">{icon('message-square')}Open match room</a></section>
<section aria-labelledby="lvh"><div class="sh"><h2 id="lvh">Live and next</h2><a href="#">All matches</a></div><div class="liverow">{lv}</div></section>
<section class="two" aria-label="Competitions">{comps}</section>
<section class="card compc" aria-labelledby="rg"><span class="pill p-teal">{icon('badge-check')}{OPEN_REG['tier']}: {OPEN_REG['organizer']}</span><h3 id="rg">{OPEN_REG['name']}, registration open</h3>
<span style="font-size:14px">{OPEN_REG['format']}. {filled} of {total} places. Closes {OPEN_REG['closes']}</span><div class="meter" role="img" aria-label="{filled} of {total}"><i style="width:{filled/total*100:.0f}%"></i></div>
<span class="pill p-ok">{icon('shield-check')}Needs a verified Game ID. Yours is verified</span><a class="btn btn-teal btn-sm" href="#" style="align-self:flex-start">Register</a></section>
<div class="two"><section class="card" aria-labelledby="rk"><div class="sh"><h2 id="rk">Ranking</h2><a href="#">Full table</a></div><ol class="lb">{lb}</ol></section>
<section class="card" aria-labelledby="ac"><div class="sh"><h2 id="ac">Around the platform</h2></div><ul class="feed">{feed}</ul></section></div>
<section class="card conv-m" aria-labelledby="ms" style="display:none"><div class="sh"><h2 id="ms">Messages</h2></div><ul class="conv">{conversations()}</ul></section>
<p class="demo">{DEMO_NOTE}</p>
<style>@media (max-width:820px){{.conv-m{{display:block!important}}}}</style>"""
    return shell("Home", main, right_col(), "Home")


def match():
    s = SERIES
    msgs = """<li class="ev ok">""" + icon("check") + """Game 3 confirmed: Ziad_Goals 2–0 Anass_99</li>
<li class="ev">""" + icon("log-in") + """Both players checked in for game 4</li>"""
    for m in CHAT:
        me = m["role"] == "You"
        role = '<span class="role">Referee</span>' if m["role"] == "Referee" else ""
        av = m["who"][:2]
        msgs += f'<li class="mm{" me" if me else ""}"><span class="av">{av}</span><div><span class="who"><b>{m["who"]}</b>{role} {m["t"]}</span><p dir="auto">{m["text"]}</p></div></li>'
    msgs += f"""<li class="actioncard" aria-labelledby="ac"><h3 id="ac">Your move: play game 4, then report</h3>
<div class="room"><div><small style="color:var(--muted)">Room code. {YOUR_GAME['room_host']}</small><br><code aria-label="hidden">•••• ••••</code></div><button class="btn btn-soft btn-sm" type="button">{icon('eye')}Show</button></div>
<div class="row"><a class="btn btn-tan" href="#report">{icon('send')}Report result</a><a class="btn btn-soft" href="#">{icon('flag')}Tell the referee about a problem</a></div></li>"""
    games = ""
    for g in s["games"]:
        sc = f'{g["score"][0]}–{g["score"][1]}' if g["score"] else ("Now" if g["state"] == "yours" else "–")
        games += f'<li class="{"mine" if g["state"] == "yours" else ""}"><span class="n">{g["n"]}</span><span class="p">{g["home"]} v {g["away"]}</span><span class="s">{sc}</span><span class="st">{g["note"]}</span></li>'
    steps = "".join(f'<li class="st-{st}">{n}</li>' for n, st in YOUR_GAME["steps"])
    form = f"""<div class="score"><div class="sc"><span class="w">Rami_Fx (you)</span><span class="ctl"><button type="button" aria-label="Your goals minus">−</button><output>0</output><button type="button" aria-label="Your goals plus">+</button></span></div>
<div class="sc"><span class="w">Badr_Atlas</span><span class="ctl"><button type="button" aria-label="Opponent goals minus">−</button><output>0</output><button type="button" aria-label="Opponent goals plus">+</button></span></div></div>
<p class="hint">{icon('eye-off')}Badr sees your report only after sending his. If they differ, a private case opens with the referee. Silence never wins a game.</p>
<label class="attach">{icon('image-plus')}Add the final-score screen (optional)</label><button class="btn btn-tan" type="button">{icon('send')}Send report</button>"""
    main = f"""<section class="thread" aria-labelledby="th">
<div class="pin"><div class="tm">{crest('NKN',36)}<span class="full"><bdi>{CLANS['NKN']['name']}</bdi></span><span class="tag">NKN</span></div><div class="agg" aria-label="Series 2 to 1">2–1<small>QF2, best of 5</small></div><div class="tm r">{crest('ATL',36)}<span class="full">Atlas Lions</span><span class="tag">ATL</span></div></div>
<p class="privacy" id="th">{icon('lock')}Match room: you, Badr_Atlas and referee Salma.M. Disputes get their own private case.</p>
<ol class="msgs">{msgs}</ol>
<form class="compose"><a class="btn btn-tan rep-m" href="#report">{icon('clipboard-check')}Report</a><input aria-label="Message" placeholder="Message Badr and the referee"><button class="btn btn-teal" type="button" aria-label="Send">{icon('send')}</button></form></section>
<p class="demo">{DEMO_NOTE}</p>"""
    right = f"""<section class="panel" aria-labelledby="yg"><div class="sh"><h2 id="yg">Game 4 of 5</h2><span class="pill p-tan">{icon('timer')}By {YOUR_GAME['deadline']}</span></div>
<ol class="steps" aria-label="Progress">{steps}</ol><h3 style="font-size:16px;font-weight:800;font-stretch:125%">Report the result</h3>{form}</section>
<section class="panel" aria-labelledby="sr"><div class="sh"><h2 id="sr">Series</h2></div><ul class="games">{games}</ul></section>
<section class="panel" aria-labelledby="ru"><div class="sh"><h2 id="ru">Rules</h2></div><p style="margin:0;font-size:13px;color:var(--muted)">{s['rules_version']}. Matching reports confirm a game; different reports open a private case. Nothing counts until it's settled.</p></section>"""
    sheet = f"""<div class="sheetwrap" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sh"><div class="sheet"><span class="grab"></span><h2 id="sh">Report game 4</h2>{form}<a class="btn btn-soft" href="#">Cancel</a></div></div>
<script>function s(){{document.getElementById('sheet').classList.toggle('open',location.hash==='#report')}}addEventListener('hashchange',s);s();</script>"""
    return shell("Match room", main, right, "My Matches", "matchpage", sheet)
