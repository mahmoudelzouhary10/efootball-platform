"""Shared building blocks for Direction D pages: the shell, crests, chips and the demo data."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "directions"))
from data import CLANS, icon  # noqa: E402

FONTS = ["ibm-plex-sans/400.css", "ibm-plex-sans/500.css", "ibm-plex-sans/600.css", "ibm-plex-sans/700.css",
         "ibm-plex-sans-arabic/400.css", "ibm-plex-sans-arabic/600.css"]

DEMO = "Direction D v2 design candidate with demonstration data. Not the final name, brand or product. Times are shown in the viewer's time zone (demo: Cairo, GMT+2); the platform stores UTC."

NAV = [("Home", "house", "home.html"), ("Compete", "trophy", "competitions.html"),
       ("Matches", "swords", "match.html"), ("Watch", "tv", "watch.html"), ("Community", "messages-square", "community.html")]


def crest(tag, s=28):
    c = CLANS[tag]
    return f'<span class="crest" style="--c1:{c["c1"]};--c2:{c["c2"]};--cs:{s}px" aria-hidden="true"></span>'


def cname(tag):
    return f'<bdi>{CLANS[tag]["name"]}</bdi>'


def chip(kind, text, ic=None, dot=False, pulse=False):
    inner = (f'<span class="dot{" pulse" if pulse else ""}"></span>' if dot else (icon(ic) if ic else "")) + text
    return f'<span class="chip c-{kind}">{inner}</span>'


LIVE_BC = chip("live", "On air", dot=True)
IN_PROG = chip("prog", "In progress", "gamepad-2")

# The eleven canonical states (components.html). Word + icon always; colour only reinforces.
STATES = {
    "scheduled": ("mute", "Scheduled", "calendar-clock"),
    "ready": ("act", "Ready", "zap"),
    "progress": ("prog", "In progress", "gamepad-2"),
    "report": ("act", "Report needed", "clipboard-pen"),
    "waiting": ("wait", "Awaiting opponent", "hourglass"),
    "disputed": ("bad", "Disputed", "triangle-alert"),
    "review": ("rev", "Under review", "scale"),
    "confirmed": ("ok", "Confirmed", "circle-check"),
    "decided": ("gold", "Referee decision", "gavel"),
    "cancelled": ("void", "Cancelled", "circle-slash"),
    "onair": ("live", "On air", None),
}


def st(key, text=None):
    k, t, ic = STATES[key]
    return chip(k, text or t, ic, dot=ic is None)


def proto_panel(title, groups, current=""):
    """Design-review control, visibly outside the product UI. groups: [(heading, [(hash, label)])]."""
    body = "".join(f"<b>{h}</b>" + "".join(f'<a href="#{k}"{" aria-current=true" if k == current else ""} data-proto="{k}">{l}</a>' for k, l in items) for h, items in groups)
    return f'<details class="proto" open aria-label="Prototype controls"><summary>Prototype: {title}</summary><div class="pl">{body}</div></details>'


def tz():
    return f'<span class="tz">{icon("globe")}Your time (Cairo, GMT+2)</span>'


def t(local, utc):
    """Local time shown; UTC kept in the markup and on hover/long-press."""
    return f'<time datetime="2026-12-17T{utc}:00Z" title="{utc} UTC">{local}</time>'


def shell(title, body, current=None, task=False, task_title="", signed_in=True, extra="", back="home.html", bar="", proto=""):
    fonts = '<link rel="stylesheet" href="../node_modules/@fontsource-variable/archivo/wdth.css">' + "".join(f'<link rel="stylesheet" href="../node_modules/@fontsource/{f}">' for f in FONTS)
    top = "".join(
        f'<a href="{h}"{" aria-current=page" if n == current else ""}>{icon(i)}<span>{n}</span>'
        + ('<span class="chip c-live" style="padding:0 6px;font-size:10px">Live</span>' if n == "Watch" else "") + "</a>"
        for n, i, h in NAV)
    bottom = "".join(
        f'<a href="{h}"{" aria-current=page" if n == current else ""}>{icon(i)}{n}'
        + ('<span class="count">1</span>' if n == "Matches" else "") + "</a>" for n, i, h in NAV)
    if signed_in:
        right = f"""<a class="iconbtn" href="notifications.html" aria-label="Notifications, 4 unread">{icon('bell')}<span class="count">4</span></a>
<a class="iconbtn desk-only" href="messages.html" aria-label="Messages, 2 unread">{icon('message-circle')}<span class="count">2</span></a>
<a class="avatar" href="player.html" aria-label="Your profile, Rami_Fx">R</a>"""
    else:
        right = '<a class="btn btn-ghost btn-s" href="auth.html">Log in</a><a class="btn btn-pri btn-s" href="auth.html">Sign up</a>'
    return f"""<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">
<meta name="theme-color" content="#0b0d10"><title>{title} · Direction D v2</title>{fonts}
<link rel="stylesheet" href="arena.css"></head><body class="{'task' if task else 'hub'}"><a class="skip" href="#main">Skip to content</a>
<header class="topbar"><div class="wrap">
<a class="iconbtn back" href="{back}" aria-label="Back">{icon('arrow-left')}</a>
<a class="brand" href="{'home.html' if signed_in else 'public.html'}"><span class="mark">e</span><span class="bn">eFootball Platform</span></a>
<span class="tasktitle">{task_title}</span>
<nav class="mainnav" aria-label="Main">{top}</nav>{right}</div></header>
<main id="main">{body}</main>
{f'<nav class="bottomnav" aria-label="Main">{bottom}</nav>' if signed_in else ''}{bar}{proto}{extra}
<script>if(location.search.includes('shoot'))document.body.classList.add('shooting')</script></body></html>"""


def demo():
    return f'<p class="demo">{DEMO}</p>'
