"""Component library: every Direction D component and its states."""
from kit import IN_PROG, LIVE_BC, chip, crest, demo, icon, shell
from pages_2 import composer, counter, ev, msg


def sw(name, var, use):
    return f'<li><span style="width:40px;height:40px;border-radius:8px;background:var({var});border:1px solid var(--line-2);flex:none"></span><span class="grow"><b>{name}</b> <code class="small">{var}</code><br><span class="small">{use}</span></span></li>'


def sec(id_, title, inner, note=""):
    n = f'<span class="small">{note}</span>' if note else ""
    return f'<section class="panel" aria-labelledby="{id_}"><div class="ph"><h2 id="{id_}" class="h2">{title}</h2>{n}</div><div class="pb section">{inner}</div></section>'


def components():
    colours = "".join([sw("Background", "--bg", "Page ground"), sw("Surface 1", "--s1", "Panels"), sw("Surface 2", "--s2", "Inputs, rows, raised parts"), sw("Surface 3", "--s3", "Hover, pressed"),
                       sw("Line", "--line", "Dividers and borders"), sw("Live, on air", "--live", "Broadcast only: on air, live chat"), sw("Action", "--act", "Your turn, primary buttons, links"),
                       sw("Confirmed", "--ok", "Confirmed results, verified"), sw("Problem", "--bad", "Disputes, errors, danger"), sw("Official", "--gold", "Referee decisions, official tier, achievements")])
    type_ = """<p class="h1">Display 40: headlines and match titles</p><p class="h2">Display 22: panel titles</p><p class="score-xl">2–1</p><p class="score-l">3–1</p>
<p>Text 15: body copy in IBM Plex Sans, 1.5 line height, used for everything you read.</p><p class="small">Small 13: meta lines and hints</p><p dir="auto">نص المستخدم بخط IBM Plex Sans Arabic</p>"""
    btns = f"""<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button class="btn btn-pri">{icon('clipboard-check')}Primary</button><button class="btn btn-sec">Secondary</button><button class="btn btn-ghost">Ghost</button><button class="btn btn-danger">{icon('square')}Danger</button>
<button class="btn btn-pri" disabled>Disabled</button><button class="btn btn-pri btn-s">Small</button><button class="btn btn-pri btn-l">Large, 52 px</button><button class="iconbtn" aria-label="Icon button">{icon('ellipsis')}</button></div>
<p class="small">States: hover lifts the surface one step, press darkens and moves 1 px, focus shows a 3 px action-blue ring offset 2 px, disabled drops to 45% with no pointer. Minimum target 44 × 44.</p>"""
    chips = f"""<div style="display:flex;gap:8px;flex-wrap:wrap">{LIVE_BC}{IN_PROG}{chip('act','Your game','zap')}{chip('ok','Confirmed','check')}{chip('bad','Reports differ','triangle-alert')}{chip('gold','Referee decision','gavel')}{chip('mute','Scheduled','clock')}<span class="prov">2–1 sent</span></div>
<p class="small">Result status, in order of trust: <b>sent</b> (dashed, never looks like a score) → <b>reports differ</b> (red, case opened) → <b>confirmed</b> (green) or <b>referee decision</b> (gold). Only the last two feed standings. Amber is reserved for broadcast: "In progress" is not "On air".</p>"""
    match = f"""<div class="scorebug cut" style="align-self:flex-start"><span>{crest('PHR',20)}PHR</span><span class="sc">2 – 1</span><span>DSH{crest('DSH',20)}</span><span class="st">G4 of 5</span></div>
<ol class="stepper" aria-label="Progress: step 3 of 5"><li class="done">Checked in</li><li class="done">Room ready</li><li class="now">Play</li><li>Report</li><li>Confirmed</li></ol>
<div class="roomcode"><div><span class="small">Room code</span><br><code>•••• ••••</code></div><button class="btn btn-sec btn-s">{icon('eye')}Show</button></div>
<ol class="games"><li class="game"><span class="gn">1</span><span class="p">Karim_10</span><span class="gs">3–1</span><span class="p r">Yassine_M</span><span class="gst">{chip('ok','Confirmed','check')}</span></li><li class="game mine"><span class="gn">4</span><span class="p">Rami_Fx</span><span class="gs"><span class="prov">Playing</span></span><span class="p r">Badr_Atlas</span><span class="gst">{chip('act','Your game','zap')}</span></li></ol>
<p class="small">The cut corner appears only on broadcast graphics (scorebug, lower third). A clan fixture lists independent games; an individual series says "best of N" and "first to N".</p>"""
    report = f"""{counter('Rami_Fx (you)',2,'Your')}{counter('Badr_Atlas',1,'Opponent')}<div class="notice">{icon('eye-off')}<span>Hidden-until-both notice. Always shown in the report sheet.</span></div>
<label class="dropzone">{icon('image-plus')}<span>Evidence drop zone</span><input type="file" class="sr"></label>
<p class="small">Bottom sheet on phones (drag handle, safe-area padding, the send button stays above the keyboard via <code>interactive-widget=resizes-content</code>); a centred dialog on desktop. Focus moves to the title on open, is trapped inside, and returns to "Report result" on close. Escape closes.</p>"""
    thread = f"""<ol class="msgs" aria-live="polite" aria-label="Messages" style="max-height:none">{ev('ok','check','Event row: game confirmed')}{ev('bad','gavel','Event row: case opened')}{msg('Salma.M','Message with a role badge','21:31','Referee')}{msg('Rami_Fx','Your own message','21:34',me=True,av='R')}{msg('Badr_Atlas','رسالة بالعربي في نفس المحادثة','21:34')}</ol>{composer('Composer')}
<p class="small">Each bubble is <code>dir="auto"</code>, so Arabic aligns right inside an English layout. Match events sit inline in the conversation. New messages are announced with <code>aria-live="polite"</code>; the composer grows to four lines.</p>"""
    forms = f"""<div class="field"><label for="f1">Default field</label><input id="f1" class="input" placeholder="Placeholder"><span class="hint">Hint text</span></div>
<div class="field"><label for="f2">Field with error</label><input id="f2" class="input err" value="12345" aria-invalid="true" aria-describedby="f2e"><span id="f2e" class="errtext">{icon('circle-alert','i i-s')}Errors say what is wrong and how to fix it.</span></div>
<label class="check"><input type="checkbox" checked> Checkbox</label>"""
    feedback = f"""<div class="notice">{icon('info')}<span>Info notice</span></div><div class="notice bad">{icon('gavel')}<span>Problem notice</span></div><div class="notice gold">{icon('list-checks')}<span>Official notice</span></div>
<div class="empty">{icon('calendar')}<b>No matches today</b><span class="small">Browse competitions open for registration.</span><a class="btn btn-sec btn-s" href="competitions.html">Find a competition</a></div>
<div class="skeleton" style="height:56px" aria-hidden="true"></div><p class="small">Loading uses skeletons with the panel's shape, never spinners in place of content. Reduced motion stops the shimmer.</p>"""
    nav = f"""<div class="seg" role="tablist"><button role="tab" aria-selected="true">Players</button><button role="tab" aria-selected="false">Clans</button></div>
<nav class="tabs" aria-label="Example"><a href="#" aria-current="page">Overview</a><a href="#">Members</a><a href="#">Results</a></nav>
<p class="small"><b>Hub screens</b> (Home, Compete, Matches, Watch, Community) show the bottom nav. <b>Task screens</b> (a match room, a case, a report) hide it and show a back button, the task title and one action bar, so the two fixed bars never stack. Content pads by <code>--nav-h</code> or <code>--bar-h</code> plus <code>env(safe-area-inset-bottom)</code>.</p>"""
    table = """<div style="overflow-x:auto"><table class="t"><thead><tr><th>#</th><th>Player</th><th class="n">Rating</th><th>Form</th></tr></thead><tbody><tr><td class="pos">1</td><td><b>Karim_10</b></td><td class="n num">1842</td><td><span class="form"><b class="w">W</b><b class="w">W</b><b class="l">L</b></span></td></tr><tr class="me"><td class="pos">14</td><td><b>Rami_Fx</b> (you)</td><td class="n num">1688</td><td><span class="form"><b class="w">W</b><b class="d">D</b><b class="w">W</b></span></td></tr></tbody></table></div>
<p class="small">Numbers are tabular and right-aligned. Your own row is tinted. On phones low-priority columns hide (<code>.hide-s</code>) and wide tables scroll inside their panel, never the page.</p>"""
    body = f"""<div class="wrap page"><header class="section"><h1 class="h1">Direction D: component library</h1><p class="small">Every component used across the 20 screens, with its states. Source: <code>arena.css</code>.</p></header>
<div class="grid g-2" style="align-items:start"><div class="section" style="gap:24px">{sec('cl','Colour',f'<ul class="list" style="margin:-16px -18px">{colours}</ul>','Each colour has one meaning')}{sec('ty','Type',type_,'Saira Condensed · IBM Plex Sans')}{sec('bt','Buttons',btns)}{sec('st','Status chips',chips)}{sec('tb','Tables',table)}</div>
<div class="section" style="gap:24px">{sec('mt','Match parts',match)}{sec('rp','Result report',report)}{sec('th','Conversation',thread)}{sec('fm','Forms',forms)}{sec('fb','Feedback and empty states',feedback)}{sec('nv','Navigation',nav)}</div></div>{demo()}</div>"""
    return shell("Components", body, None)
