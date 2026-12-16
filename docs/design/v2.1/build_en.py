#!/usr/bin/env python3
"""v2.1, English only (O-101): the six v2 screens rebuilt in English, written to ../app2/.

Changes from v2 (build.py, kept untouched for reference):
  - English only: no language switch, LTR everywhere, scores always read left to right.
  - The current product name in the header (no rename is approved).
  - Some user content stays Arabic (a clan name, a chat line), isolated with dir="auto",
    to show that an English interface carries Arabic content.
  - The match screen is now a Match Room with the approved workflow: both players report
    independently, matching reports confirm, different reports open a dispute automatically,
    silence never confirms.
Sample data only.
"""
import os
import types

# build.py evaluates sample data (group names, roster notes) at import time, so the language
# must be English before it runs: load its source with L set to "en".
_HERE = os.path.dirname(os.path.abspath(__file__))
b = types.ModuleType("build")
b.__file__ = os.path.join(_HERE, "build.py")
_src = open(b.__file__, encoding="utf-8").read().replace('L = "ar"', 'L = "en"', 1)
exec(compile(_src, b.__file__, "exec"), b.__dict__)
assert b.L == "en"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app2")
BRAND = "eFootball Platform"

# User content in Arabic, shown as written (the interface around it stays English).
ARABIC_NAMES = {"FNL": "فرسان النيل"}
_C = b.C


def C(tag):
    if tag in ARABIC_NAMES:
        return f'<bdi dir="auto">{ARABIC_NAMES[tag]}</bdi>'
    return _C(tag)


b.C = C


def page(screen, title, body, nav, dock="", fx=False):
    links = [("home", "Home"), ("tournament", "Tournaments"), ("match", "Matches"),
             ("clan", "Clans"), ("player", "Players"), ("admin", "Admin")]
    nl = "".join(
        f'<a href="{k}.html"{" aria-current=\"page\"" if k == nav else ""}>{v}</a>' for k, v in links
    )
    fxs = '<script type="module" src="../assets/system.js"></script>' if fx else ""
    # Links between screens drop the old -en suffix.
    body = body.replace("-en.html", ".html")
    dock = dock.replace("-en.html", ".html")
    return f"""<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title} · {BRAND}</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="#18191b">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../app/app.css">
<link rel="stylesheet" href="en.css">
</head>
<body>
<!-- design preview v2.1 (English only): sample data -->
<a class="skip" href="#main">Skip to content</a>
<header class="mast"><div class="wrap mast__bar">
  <a class="logo" href="home.html">eFootball<b> </b>Platform</a>
  <nav class="mast__links" aria-label="Main">{nl}</nav>
  <div class="mast__end">
    <a class="me" href="player.html"><span class="mono" style="width:34px;height:34px;border-radius:9px;font-size:13px">RF</span><span class="lat">Rami_Fx</span></a>
  </div>
</div></header>
<main id="main"{' class="has-dock"' if dock else ''}>
{body}
</main>
<footer class="foot"><div class="wrap"><span>&copy; 2026 {BRAND} · Design preview v2.1 with sample data. Not the final name.</span><span>English interface · content in any language</span></div></footer>
{dock}
{fxs}
</body>
</html>
"""


b.page = page

# ---------------------------------------------------------------- Match Room (replaces the v2 match centre)
# n, player a (Cairo Eagles), report a, player b (Desert Wolves), report b, state
ROOM_GAMES = [
    (1, "Hamada.GK", (3, 1), "Fahd.Ksa", (3, 1), "ok"),
    (2, "Basha99", (0, 2), "Yousef.07", (0, 2), "ok"),
    (3, "Nour.Lb", (2, 1), "Saqr_10", (2, 1), "ok"),
    (4, "Ziad.Cairo", (1, 0), "Omda.DZ", (0, 0), "dispute"),
    (5, "Kareem_8", None, "Rami_Fx", None, "play"),
]


def s(x):
    return f"{x[0]}–{x[1]}" if x else "–"


def room_chip(st):
    return {
        "ok": b.chip("ok", "Confirmed"),
        "dispute": b.chip("bad", "Dispute open"),
        "play": b.chip("hot", "In play"),
        "wait": b.chip("wait", "One report in"),
    }[st]


def room_tracker():
    out = []
    for n, pa, ra, pb, rb, st in ROOM_GAMES:
        slot = {"ok": "a", "dispute": "x", "play": "w"}[st]
        score = s(ra) if st == "ok" else ("?" if st == "dispute" else "–")
        out.append(
            f'<div class="slot slot--{slot}"><div class="slot__n">Game {n}</div>'
            f'<div class="slot__s">{score}</div><div class="slot__p"><span>{pa}</span><span>{pb}</span></div>'
            f'<div class="slot__st">{room_chip(st)}</div></div>'
        )
    return '<div class="tracker" style="--n:5" role="list" aria-label="The five games">' + "".join(out) + "</div>"


def match():
    rows = ""
    for n, pa, ra, pb, rb, st in ROOM_GAMES:
        if st == "ok":
            reports = f'<span class="score">{s(ra)}</span>'
            note = "Both reports match"
        elif st == "dispute":
            reports = f'<span class="reports"><span title="Cairo Eagles report">{s(ra)}</span><span title="Desert Wolves report">{s(rb)}</span></span>'
            note = 'Reports differ · <a href="#case">Case A-104</a>'
        else:
            reports = '<span class="score score--none">–</span>'
            note = "Playing now · report by 22:40"
        rows += (
            f'<tr><td class="n num hide-sm">{n}</td><td><span class="lat">{pa}</span></td>'
            f'<td class="c">{reports}</td><td><span class="lat">{pb}</span></td>'
            f'<td class="hide-sm">{room_chip(st)}</td><td class="muted e hide-sm" style="font-size:14px">{note}</td></tr>'
        )

    body = f"""
<section class="band band--lit">
  <div class="band__fx" data-fx="god-rays" data-fx-seed="7" data-fx-params='{{"originX":0.5,"originY":-0.35,"tilt":0,"spread":80,"intensity":0.8,"density":0.4,"dust":0.35,"calmX":0.5,"calmY":0.55,"calm":0.7}}' aria-hidden="true"></div>
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="tournament.html">North Cup</a><span aria-hidden="true">/</span><span>Round of 16</span><span aria-hidden="true">/</span><span>Tie 3 of 8</span></nav>
    <div class="vs">
      <div class="vs__side">{b.crest('NSR', 'xl')}<div><h1 class="vs__name"><a href="clan.html">{C('NSR')}</a></h1><p class="vs__meta">Group B winners</p></div></div>
      <div class="vs__score">
        <div style="margin-bottom:14px">{b.chip('hot', 'In progress')}</div>
        <div class="vs__big" aria-label="Official score 2 to 1"><span>2</span><i aria-hidden="true"></i><span>1</span></div>
        <p class="vs__label">Official score · confirmed games only</p>
      </div>
      <div class="vs__side vs__side--b">{b.crest('DHB', 'xl')}<div><p class="vs__name"><a href="clan.html">{C('DHB')}</a></p><p class="vs__meta">Group D runners-up</p></div></div>
    </div>
    <div style="padding-bottom:40px">{room_tracker()}</div>
  </div>
</section>

<div class="wrap">
  <div class="cols sec">
    <section aria-labelledby="room-h">
      <div class="sec__head"><h2 class="h2" id="room-h">Your game<small>Game 5 · <span class="lat">Kareem_8</span> against you</small></h2>{b.chip('hot', 'In play')}</div>

      <ol class="steps" aria-label="Game 5 progress">
        <li class="done"><b>Checked in</b><span>both, 22:01</span></li>
        <li class="done"><b>Room ready</b><span>host Kareem_8</span></li>
        <li class="now"><b>Play</b><span>now</span></li>
        <li><b>Report</b><span>by 22:40</span></li>
        <li><b>Confirmed</b><span>when reports match</span></li>
      </ol>

      <div class="panel room">
        <div class="room__code">
          <div><p class="muted small">Friend match room</p><p class="code" aria-label="Room code hidden">•••• ••</p></div>
          <a class="btn btn--ghost btn--sm" href="#room-h">Show code</a>
        </div>
        <p class="muted small">Only you and <span class="lat">Kareem_8</span> can see this code. It is never shown to spectators or written to logs.</p>
      </div>

      <form class="panel report" aria-labelledby="report-h" onsubmit="return false">
        <h3 class="h3" id="report-h">Report your result</h3>
        <p class="muted small">Your opponent reports separately. You won't see their report until you send yours.</p>
        <div class="report__score">
          <div class="side"><span class="who-label"><span class="lat">Kareem_8</span></span><div class="step"><button type="button" aria-label="Kareem_8 one less">−</button><output>1</output><button type="button" aria-label="Kareem_8 one more">+</button></div></div>
          <span class="dash" aria-hidden="true">–</span>
          <div class="side"><span class="who-label"><span class="lat">Rami_Fx</span> (you)</span><div class="step"><button type="button" aria-label="Rami_Fx one less">−</button><output>2</output><button type="button" aria-label="Rami_Fx one more">+</button></div></div>
        </div>
        <label class="upload"><span><b>Final-whistle screenshot</b><br><span class="muted small">Required in this cup. Shown only to you, your opponent and officials.</span></span><span class="btn btn--ghost btn--sm">Add image</span></label>
        <div class="report__act"><button class="btn btn--primary" type="submit">Send report 1–2</button><span class="muted small">You can correct it until your opponent reports.</span></div>
      </form>

      <div class="panel case" id="case">
        <div><p class="h3">Game 4 is under review</p>
        <p class="muted small" style="margin-top:4px">The two reports differ (1–0 and 0–0), so a dispute opened automatically. Referee Salma.M is reviewing it with <span class="lat">Ziad.Cairo</span> and <span class="lat">Omda.DZ</span> in a private conversation. Game 4 doesn't count until it is decided.</p></div>
        <span class="chip chip--bad">Case A-104</span>
      </div>

      <div class="sec__head" style="margin-top:40px"><h2 class="h2">All games<small>The clan that wins more confirmed games wins the tie.</small></h2></div>
      <div class="panel scroll-x"><table class="table">
        <thead><tr><th class="n hide-sm">#</th><th>{C('NSR')}</th><th class="c">Result</th><th>{C('DHB')}</th><th class="hide-sm">Status</th><th class="e hide-sm">Detail</th></tr></thead>
        <tbody>{rows}</tbody></table></div>
    </section>

    <aside style="display:grid;gap:20px">
      <div class="panel chat" aria-labelledby="chat-h">
        <h2 class="h3" id="chat-h">Game 5 chat</h2>
        <ol class="msgs">
          <li class="sys">Kareem_8 checked in · 21:58</li>
          <li class="sys">Rami_Fx checked in · 22:01</li>
          <li><b class="lat">Kareem_8</b><p dir="auto">جاهز؟ الروم جاهزة</p><time>22:03</time></li>
          <li class="me"><b class="lat">Rami_Fx</b><p dir="auto">Joining now</p><time>22:03</time></li>
          <li class="sys">Kareem_8 opened the room · 22:04</li>
        </ol>
        <div class="chat__in"><span class="muted">Message Kareem_8</span><span class="btn btn--ghost btn--sm">Send</span></div>
        <p class="muted small">Officials can read this chat if a dispute opens.</p>
      </div>
      <div class="panel rules"><h2 class="h3">Rules for this tie</h2><ul>
        <li>5 individual games, one per player.</li>
        <li>Both players report each game. Matching reports confirm it.</li>
        <li>Different reports open a dispute automatically.</li>
        <li>No report by the deadline: an official decides. Silence is never a win.</li>
        <li>A level tie goes to a decider between the two leading players.</li></ul></div>
      <div class="panel" style="padding:22px 24px"><h2 class="h3" style="margin-bottom:16px">Log</h2><ol class="log">
        <li class="w"><span>Game 4: reports differ, dispute A-104 opened</span><time>21:55</time></li>
        <li><span>Game 3 confirmed 2–1</span><time>21:44</time></li>
        <li><span>Game 2 confirmed 0–2</span><time>21:31</time></li>
        <li><span>Game 1 confirmed 3–1</span><time>21:18</time></li>
        <li><span>Tie started</span><time>21:00</time></li></ol></div>
    </aside>
  </div>
</div>"""
    dock = '<a class="dock dock--task" href="#report-h"><b>Your game 5</b><span>Report by 22:40</span></a>'
    return page("match", f"{_C('NSR')} – {_C('DHB')} · Match Room", body, "match", dock, fx=True)


b.SCREENS["match"] = match

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for k, f in b.SCREENS.items():
        with open(os.path.join(OUT, f"{k}.html"), "w") as fh:
            fh.write(f())
    print("built", len(b.SCREENS), "English pages into app2/")
