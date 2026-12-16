"""One representative component sheet per direction, drawn with that direction's tokens."""
from data import icon

STATUSES = [  # (label, kind, icon) — every status has text and an icon, never colour alone
    ("Live broadcast", "live-strong", "radio"), ("In progress", "live", "activity"), ("Upcoming", "info", "clock"),
    ("Full time", "neutral", "flag"), ("Confirmed", "ok", "check"), ("Reports differ", "warn", "triangle-alert"),
    ("Referee decision", "gold", "gavel"), ("No-show reported", "bad", "user-x"),
]
VERIF = [("Not verified", "neutral", "shield-question"), ("Verification pending", "info", "hourglass"),
         ("Verified", "ok", "shield-check"), ("Not accepted", "bad", "shield-x"), ("Revoked", "bad", "shield-off"),
         ("Verify again", "warn", "shield-alert")]


def render(title, head_links, t):
    """t: dict of CSS custom property values plus 'shape' (css for corners) and 'name'."""
    css = f"""
:root{{--bg:{t['bg']};--s:{t['s']};--s2:{t['s2']};--ink:{t['ink']};--muted:{t['muted']};--line:{t['line']};
--pri:{t['pri']};--pri-ink:{t['pri_ink']};--live:{t['live']};--live-ink:{t['live_ink']};--ok:{t['ok']};--warn:{t['warn']};--bad:{t['bad']};--gold:{t['gold']};
--d:{t['d']};--t:{t['t']}}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 var(--t)}}
.i{{width:18px;height:18px;stroke-width:2;flex:none}}
main{{max-width:1240px;margin:0 auto;padding:36px 28px 60px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}}
h1{{grid-column:1/-1;margin:0;font:800 44px/1 var(--d)}}
.lead{{grid-column:1/-1;margin:-8px 0 0;color:var(--muted)}}
section{{background:var(--s);padding:20px;{t['shape']}}}
h2{{margin:0 0 14px;font:800 22px/1 var(--d)}}
.row{{display:flex;flex-wrap:wrap;gap:10px;align-items:center}}
.btn{{display:inline-flex;align-items:center;gap:8px;min-height:46px;padding:0 18px;font:700 15px var(--t);border:2px solid transparent;cursor:pointer;{t['btn_shape']}}}
.b1{{background:var(--pri);color:var(--pri-ink)}}.b2{{background:transparent;border-color:var(--line);color:var(--ink)}}.b3{{background:var(--s2);color:var(--ink)}}
.b4{{background:transparent;color:var(--bad);border-color:var(--bad)}}.b1.focus{{outline:3px solid var(--ink);outline-offset:2px}}
.b1[disabled]{{opacity:.45;cursor:not-allowed}}
.st{{display:inline-flex;align-items:center;gap:6px;font:700 13px var(--t);padding:5px 10px;{t['chip_shape']}}}
.k-live-strong{{background:var(--live);color:var(--live-ink)}}.k-live{{color:var(--live);background:color-mix(in srgb,var(--live) 14%,transparent)}}
.k-info{{color:var(--pri);background:color-mix(in srgb,var(--pri) 14%,transparent)}}.k-neutral{{color:var(--muted);background:var(--s2)}}
.k-ok{{color:var(--ok);background:color-mix(in srgb,var(--ok) 14%,transparent)}}.k-warn{{color:var(--warn);background:color-mix(in srgb,var(--warn) 16%,transparent)}}
.k-gold{{color:var(--gold);background:color-mix(in srgb,var(--gold) 16%,transparent)}}.k-bad{{color:var(--bad);background:color-mix(in srgb,var(--bad) 12%,transparent)}}
label{{display:flex;flex-direction:column;gap:6px;font-weight:600;font-size:14px}}
input{{min-height:48px;padding:0 14px;border:1px solid var(--line);background:var(--s2);color:var(--ink);font:inherit;{t['btn_shape']}}}
input.err{{border:2px solid var(--bad)}}.errt{{color:var(--bad);font-size:13px;font-weight:600;display:flex;gap:6px;align-items:center}}
.hint{{color:var(--muted);font-size:13px;font-weight:400}}
.bug{{display:inline-flex;align-items:stretch;font:800 26px/1 var(--d)}}.bug span{{padding:10px 14px;background:var(--s2)}}.bug .sc{{background:var(--ink);color:var(--bg)}}
.mc{{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;padding:12px;background:var(--s2);{t['btn_shape']}}}
.mc b{{font:800 24px var(--d)}}.mc .r{{text-align:right}}
.br{{display:grid;grid-template-columns:1fr 24px 1fr;align-items:center}}
.br .m{{display:flex;flex-direction:column;gap:2px}}.br .m div{{display:flex;justify-content:space-between;padding:6px 10px;background:var(--s2);font-size:14px}}
.br .m div.w{{font-weight:700}}.br .ln{{height:100%;border:2px solid var(--line);border-left:0;height:60%}}
.chat p{{margin:0;padding:8px 12px;background:var(--s2);max-width:80%}}.chat p.me{{margin-left:auto;background:var(--pri);color:var(--pri-ink)}}
.chat{{display:flex;flex-direction:column;gap:8px}}.chat small{{color:var(--muted)}}
.note{{display:flex;gap:12px;padding:12px;background:var(--s2);align-items:flex-start}}.note .dot{{width:10px;height:10px;border-radius:50%;background:var(--pri);margin-top:6px;flex:none}}
.skel{{height:14px;background:linear-gradient(90deg,var(--s2),var(--line),var(--s2));background-size:200% 100%;animation:sh 1.4s infinite}}@keyframes sh{{to{{background-position:-200% 0}}}}
@media (prefers-reduced-motion:reduce){{.skel{{animation:none}}}}
.empty{{text-align:center;padding:20px;border:2px dashed var(--line);display:flex;flex-direction:column;gap:8px;align-items:center}}
.dlg{{border:1px solid var(--line);padding:16px;display:flex;flex-direction:column;gap:12px;background:var(--s2)}}
table{{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}}th{{text-align:left;font-size:12px;color:var(--muted);padding:8px 6px;border-bottom:1px solid var(--line)}}td{{padding:10px 6px;border-bottom:1px solid var(--line)}}
.sw{{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}}.sw div{{height:64px;display:flex;align-items:flex-end;padding:6px;font-size:11px;font-weight:700;border:1px solid var(--line)}}
@media (max-width:800px){{main{{grid-template-columns:minmax(0,1fr);padding:20px 14px}}h1{{font-size:32px}}}}
"""
    st = "".join(f'<span class="st k-{k}">{icon(i)}{n}</span>' for n, k, i in STATUSES)
    vf = "".join(f'<span class="st k-{k}">{icon(i)}{n}</span>' for n, k, i in VERIF)
    sw = "".join(f'<div style="background:{v};color:{c}">{n}</div>' for n, v, c in t["swatches"])
    return f"""<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Components · {title}</title>{head_links}<style>{css}{t.get('extra','')}</style></head><body><main>
<h1>{title}: components</h1><p class="lead">Representative styles, with demonstration data. Status always has text and an icon, never colour alone. Touch targets are at least 44 px.</p>
<section><h2>Colour and type</h2><div class="sw">{sw}</div><p style="font:800 34px/1.1 var(--d);margin:16px 0 4px">Quarter-final 2, game 4</p><p style="margin:0">Body text in the interface face. User content in any language: <bdi>فرسان النيل</bdi> v Atlas Lions.</p></section>
<section><h2>Buttons</h2><div class="row"><button class="btn b1">{icon('send')}Send report</button><button class="btn b2">Cancel</button><button class="btn b3">{icon('message-circle')}Chat</button><button class="btn b4">{icon('flag')}Report a problem</button></div>
<div class="row" style="margin-top:10px"><button class="btn b1 focus">Focused</button><button class="btn b1" disabled>Not available yet</button></div></section>
<section><h2>Match status</h2><div class="row">{st}</div></section>
<section><h2>Game ID verification</h2><div class="row">{vf}</div></section>
<section><h2>Inputs and errors</h2><label>Game ID<input value="4821 0937 5512 6" inputmode="numeric" aria-describedby="h1"><span class="hint" id="h1">The 13-digit User ID from your game profile.</span></label>
<label style="margin-top:12px">Reason<input class="err" value="ok" aria-invalid="true"><span class="errt">{icon('circle-alert')}Write at least 10 characters.</span></label></section>
<section><h2>Scoreboard and match card</h2><div class="bug" aria-label="Nile Knights 2, Atlas Lions 1"><span>NKN</span><span class="sc">2 – 1</span><span>ATL</span></div>
<div class="mc" style="margin-top:12px"><b>Rami_Fx</b><span class="st k-live">{icon('activity')}In progress</span><b class="r">Badr_Atlas</b></div></section>
<section><h2>Bracket (connected)</h2><div class="br"><div class="m"><div class="w"><span><bdi>فرسان النيل</bdi></span><b>3</b></div><div><span>Atlas Lions</span><b>1</b></div></div><div class="ln"></div>
<div class="m"><div><span>Winner QF2</span><b>–</b></div><div><span>Winner QF1</span><b>–</b></div></div></div>
<p class="hint" style="margin-top:8px">8 clans from 4 groups. Unresolved results never advance anyone.</p></section>
<section><h2>Table</h2><table><thead><tr><th>#</th><th>Clan</th><th>P</th><th>W</th><th>Pts</th></tr></thead><tbody><tr><td>1</td><td><bdi>فرسان النيل</bdi></td><td>3</td><td>3</td><td>9</td></tr><tr><td>2</td><td>Gulf Tide</td><td>3</td><td>2</td><td>6</td></tr></tbody></table></section>
<section><h2>Chat</h2><div class="chat"><small>Salma.M, referee, 21:31</small><p>Game 4 room is ready.</p><p class="me">Joining now.</p><p dir="auto">يلا بالتوفيق 👊</p></div></section>
<section><h2>Notification</h2><div class="note"><span class="dot" aria-hidden="true"></span><div><b>Your opponent reported game 4</b><br><span class="hint">Send your report by 21:55 UTC. You'll see theirs after.</span></div></div></section>
<section><h2>Loading, empty, error</h2><div style="display:flex;flex-direction:column;gap:8px" aria-busy="true" aria-label="Loading"><div class="skel" style="width:60%"></div><div class="skel"></div></div>
<div class="empty" style="margin-top:14px">{icon('calendar')}<b>No matches yet</b><span class="hint">Register for a competition to see your fixtures here.</span><button class="btn b1">Browse competitions</button></div>
<p class="errt" style="margin-top:12px">{icon('wifi-off')}Couldn't load the bracket. Check your connection and try again.</p></section>
<section><h2>Confirmation dialog</h2><div class="dlg" role="dialog" aria-label="Send this report?"><b style="font:800 22px var(--d)">Send 2–1 for game 4?</b><span class="hint">You can't change it after sending. Badr won't see it until he sends his.</span><div class="row"><button class="btn b1">Send report</button><button class="btn b2">Go back</button></div></div></section>
</main></body></html>"""
