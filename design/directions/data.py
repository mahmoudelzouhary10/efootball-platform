"""Demonstration data shared by the three design directions. Internally consistent:

- Arab Clan Cup, Season 1 (official): 16 clans, 4 groups of 4, top 2 of each group go to an
  8-clan knockout. Today: quarter-finals. Clan matches are best of 5 individual games.
- Weekend Open #12 (verified organizer, individual, rated): registration open, 128 places.
- Gulf Masters (official, individual): round of 16 in progress.
All names, scores and times are invented demo data. Times are UTC.
"""
from pathlib import Path

ICONS = Path(__file__).resolve().parent.parent / "node_modules" / "lucide-static" / "icons"


def icon(name: str, cls: str = "i", label: str | None = None) -> str:
    svg = (ICONS / f"{name}.svg").read_text()
    svg = svg[svg.index("<svg"):]
    aria = f'role="img" aria-label="{label}"' if label else 'aria-hidden="true" focusable="false"'
    svg = svg.replace("<svg", f'<svg class="{cls}" {aria}', 1)
    # lucide ships width/height 24; sizes come from CSS
    return svg.replace('width="24"', "").replace('height="24"', "")


ME = {"username": "Rami_Fx", "display": "Rami", "clan": "NKN"}

CLANS = {
    "NKN": {"name": "فرسان النيل", "latin": "Nile Knights", "tag": "NKN", "c1": "#1f5fbf", "c2": "#f2c230"},
    "ATL": {"name": "Atlas Lions", "latin": "Atlas Lions", "tag": "ATL", "c1": "#b3202c", "c2": "#1d7a46"},
    "PHR": {"name": "Pharaohs FC", "latin": "Pharaohs FC", "tag": "PHR", "c1": "#c8962a", "c2": "#1a1a1a"},
    "DSH": {"name": "Desert Hawks", "latin": "Desert Hawks", "tag": "DSH", "c1": "#d8682b", "c2": "#2b2b2b"},
    "CDR": {"name": "Cedars United", "latin": "Cedars United", "tag": "CDR", "c1": "#1b7f4e", "c2": "#ffffff"},
    "SHM": {"name": "صقور الشام", "latin": "Sham Falcons", "tag": "SHM", "c1": "#5b2a86", "c2": "#e8e0f2"},
    "GLF": {"name": "Gulf Tide", "latin": "Gulf Tide", "tag": "GLF", "c1": "#0f7c8c", "c2": "#f4f1e8"},
    "MGR": {"name": "Maghreb Stars", "latin": "Maghreb Stars", "tag": "MGR", "c1": "#c3352b", "c2": "#f0b429"},
}

# Quarter-finals of the Arab Clan Cup (8 clans from 4 groups x 2).
QUARTERS = [
    {"id": "QF1", "home": "PHR", "away": "DSH", "score": (2, 1), "state": "broadcast", "game": "Game 4 in play", "time": "20:00"},
    {"id": "QF2", "home": "NKN", "away": "ATL", "score": (2, 1), "state": "live", "game": "Game 4 next", "time": "21:00"},
    {"id": "QF3", "home": "CDR", "away": "SHM", "score": (0, 0), "state": "upcoming", "game": "Check-in opens 21:45", "time": "22:15"},
    {"id": "QF4", "home": "GLF", "away": "MGR", "score": (3, 1), "state": "done", "game": "Full time", "time": "18:00"},
]

# The match room: QF2, Nile Knights v Atlas Lions, best of 5. Series 2-1 before game 4.
SERIES = {
    "competition": "Arab Clan Cup, Season 1",
    "stage": "Quarter-final 2",
    "format": "Clan match, best of 5 games",
    "home": "NKN",
    "away": "ATL",
    "score": (2, 1),
    "referee": "Salma.M",
    "rules_version": "Rules v1.2, published 3 Jun",
    "games": [
        {"n": 1, "home": "Karim_10", "away": "Yassine_M", "score": (3, 1), "state": "confirmed", "note": "Both reports matched"},
        {"n": 2, "home": "Omar.Shadow", "away": "Hamza_Lion", "score": (1, 2), "state": "confirmed", "note": "Decided by the referee after a dispute (case A-104)"},
        {"n": 3, "home": "Ziad_Goals", "away": "Anass_99", "score": (2, 0), "state": "confirmed", "note": "Both reports matched"},
        {"n": 4, "home": "Rami_Fx", "away": "Badr_Atlas", "score": None, "state": "yours", "note": "Room ready. Report by 21:55"},
        {"n": 5, "home": "Tarek.K", "away": "Ilyas_Pro", "score": None, "state": "pending", "note": "Only if needed"},
    ],
}

YOUR_GAME = {
    "n": 4,
    "you": "Rami_Fx",
    "opp": "Badr_Atlas",
    "opp_clan": "ATL",
    "opp_record": "11 W, 3 L this season",
    "opp_form": ["W", "W", "L", "W", "W"],
    "steps": [("Checked in", "done"), ("Room ready", "done"), ("Play", "now"), ("Report", "next"), ("Confirmed", "next")],
    "deadline": "21:55 UTC",
    "room_host": "Badr_Atlas hosts the room",
}

CHAT = [
    {"who": "Salma.M", "role": "Referee", "text": "Game 4 room is ready. Badr hosts. Report the score within 20 minutes of the final whistle.", "t": "21:31"},
    {"who": "Badr_Atlas", "role": None, "text": "Room code sent above. Ready when you are.", "t": "21:33"},
    {"who": "Rami_Fx", "role": "You", "text": "Joining now, give me one minute.", "t": "21:34"},
    {"who": "Badr_Atlas", "role": None, "text": "يلا بالتوفيق 👊", "t": "21:34"},
]

LIVE = [
    {"comp": "Gulf Masters", "stage": "Round of 16", "home": "Faisal_7", "away": "Nasser.Q", "score": (1, 1), "min": "Game 1, in play"},
    {"comp": "Arab Clan Cup", "stage": "QF2", "home": "Nile Knights", "away": "Atlas Lions", "score": (2, 1), "min": "Series, game 4 next"},
    {"comp": "Gulf Masters", "stage": "Round of 16", "home": "Ali.Razor", "away": "Hamad_10", "score": (0, 2), "min": "Game 2, in play"},
]

UPCOMING = [
    {"comp": "Arab Clan Cup", "stage": "QF3", "home": "Cedars United", "away": "صقور الشام", "time": "22:15"},
    {"comp": "Gulf Masters", "stage": "Round of 16", "home": "Saud_GK", "away": "Mazen.F", "time": "22:30"},
]

RESULTS = [
    {"comp": "Arab Clan Cup", "stage": "QF4", "home": "Gulf Tide", "away": "Maghreb Stars", "score": (3, 1)},
    {"comp": "Weekend Open #11", "stage": "Final", "home": "Youssef.Z", "away": "Karim_10", "score": (2, 3)},
]

RANKING = [
    (1, "Karim_10", "NKN", 1842, "+24"),
    (2, "Faisal_7", "GLF", 1810, "+8"),
    (3, "Hamza_Lion", "ATL", 1795, "-6"),
    (4, "Youssef.Z", "MGR", 1771, "+31"),
    (5, "Omar.Shadow", "NKN", 1760, "-12"),
]

ACTIVITY = [
    "Cedars United opened recruitment for two midfield specialists.",
    "Weekend Open #12 has 87 of 128 places taken.",
    "Referee decision published for QF2 game 2 (case A-104).",
]

ANNOUNCEMENT = "Season 1 knockout rules v1.2 are published. Unresolved results never count towards advancement."

OPEN_REG = {
    "name": "Weekend Open #12",
    "organizer": "Delta Cups",
    "tier": "Verified organizer",
    "format": "Individual, single elimination, rated",
    "places": (87, 128),
    "closes": "Fri 20:00 UTC",
    "needs_verified": True,
}

FEATURED = [
    {"name": "Arab Clan Cup", "tier": "Official", "stage": "Quarter-finals today", "detail": "16 clans, 4 groups, 8 in the knockout"},
    {"name": "Gulf Masters", "tier": "Official", "stage": "Round of 16 live", "detail": "Individual, 32 players"},
]

BROADCAST = {
    "title": "QF1: Pharaohs FC v Desert Hawks",
    "comp": "Arab Clan Cup, Season 1",
    "score": (2, 1),
    "status": "Live on the platform",
    "viewers": 1240,
    "caster": "Commentary: Adel & Mona",
}

DEMO_NOTE = "Design concept with demonstration data. Not the final name or the final product."
