"""Builds Direction D v2 into design/d2/*.html."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pages_1 as p1, pages_2 as p2, pages_3 as p3
import pages_clanroom as pcr, pages_match as pm, pages_case as pc, pages_watch as pw, pages_hub as ph, pages_people as pp, pages_comp as pk
PAGES = {
 "public": ph.public, "home": ph.home, "competitions": ph.competitions, "tournament": ph.tournament, "bracket": ph.standings,
 "match": pm.match, "match-clan": pcr.clan_room, "report": pc.report,
 "dispute": pc.dispute_player, "dispute-referee": pc.dispute_referee, "dispute-admin": pc.dispute_admin,
 "community": pp.community, "messages": pp.messages, "discover": pp.discover, "clan": pp.clan, "player": pp.player, "rankings": p3.rankings,
 "watch": pw.watch, "live": pw.live, "control-room": pw.control_room, "graphics": pw.graphics,
 "organizer": pp.organizer, "admin": p3.admin, "notifications": pp.notifications, "install": pp.install, "states": pp.states, "auth": p3.auth,
 "components": pk.components,
}
here = os.path.dirname(os.path.abspath(__file__))
for name, fn in PAGES.items():
    html = fn().replace(" UTC</", "</")  # v1 pages: viewer's time, UTC stays in markup
    with open(os.path.join(here, f"{name}.html"), "w", encoding="utf-8") as f:
        f.write(html)
print(len(PAGES), "pages")
