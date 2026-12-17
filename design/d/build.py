"""Builds Direction D pages into design/d/*.html."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import pages_1 as p1, pages_2 as p2, pages_3 as p3, pages_4 as p4
PAGES = {
 "public": p1.public, "home": p1.home, "competitions": p1.competitions, "tournament": p1.tournament, "bracket": p1.bracket,
 "match-individual": p2.individual_room, "match-clan": p2.clan_room, "report": p2.result_submission, "report-states": p2.result_states,
 "dispute": p2.dispute, "community": p2.community, "messages": p2.messages,
 "clan": p3.clan, "player": p3.player, "rankings": p3.rankings, "watch": p3.watch, "control-room": p3.control_room,
 "organizer": p3.organizer, "admin": p3.admin, "notifications": p3.notifications, "auth": p3.auth, "components": p4.components,
}
here = os.path.dirname(os.path.abspath(__file__))
for name, fn in PAGES.items():
    with open(os.path.join(here, f"{name}.html"), "w", encoding="utf-8") as f:
        f.write(fn())
print(len(PAGES), "pages")
