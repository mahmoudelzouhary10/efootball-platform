# Design exploration: three directions (O-1, revision after the v2.1 review)

This branch, `design/exploration`, is separate from the application. **None of this replaces the production design system** until the owner chooses a direction. Every screen uses demonstration data. The name shown is temporary.

- **Build:** `cd design && npm i && python3 directions/build.py && node shoot.cjs a b c`. Pages are written to `out/<direction>/` and screenshots to `shots/`.
- **Screenshots:** taken at real viewport sizes: 1440×900 desktop, and 360, 390 and 430 px mobile at 2× density. The `-screen` files show the first screen exactly as a phone shows it; the others are full pages.
- **Each direction has:** a home page, a match room and a component sheet. Mobile shots of the match room include its Chat tab (A and B) or the report sheet (C).
- **Demo data, consistent across all three:**
  - Arab Clan Cup: 16 clans in 4 groups; the top 2 of each group make an 8-clan knockout.
  - Tonight: the quarter-finals. QF2 is Nile Knights v Atlas Lions, best of 5, series at 2–1; game 4 is Rami_Fx v Badr_Atlas.
  - Only QF1 is broadcast. The other matches are "in progress" with scores only.
- **Rules kept in every direction:**
  - Independent reports, hidden from the opponent until they send theirs.
  - Differing reports open a private case with the referee.
  - Nothing unresolved counts towards standings or advancement, and silence never wins.

## Direction A — Matchday

The printed matchday programme and the stadium board, made digital.

- **Look:** light paper (`#f4f5f1`), pitch green (`#0c5a3c`), card red (`#c8102e`) for anything that needs your action, and gold only for Official.
- **Type:** Big Shoulders Display for scores, times and headings; Public Sans for text.
- **Home:** fixtures read like a programme, kick-off time first. Your next match is a ticket stub.
- **Match room:** a team sheet for the series, your game in the centre, and the touchline chat beside it.

**Strengths:**

- The most recognisable without a logo, and the most "football".
- Calm and readable in daylight.
- Prestige comes from typography rather than effects.

**Weaknesses:**

- A light theme is less expected in esports, and it's bright in the evenings, when most matches are played.
- The editorial density needs care on small phones (the header and board take about 40% of the first screen in the match room).
- It needs a dark mode later.

## Direction B — Broadcast (recommended)

The visual language of a live esports production.

- **Look:**
  - A deep navy studio (`#0d1428`) with scorebugs, lower-thirds and cut corners.
  - Two signal colours with fixed meanings: **amber = live**, **blue = your turn**. Everything else stays quiet.
- **Type:** Saira Condensed for display, IBM Plex Sans for text.
- **Home:** an "On air" stage for the one broadcast the owner chose, a multiview of the quarter-finals, and a persistent **Your turn** bar under the header.
- **Match room:** a control desk with the series strip, your game's console, and the chat docked beside it.
- **Mobile:** a sticky scorebug, the tabs Your game, Chat, Series and Rules, and an action bar with Chat and Report result above the main navigation.

**Strengths:**

- The strongest competitive identity, and a natural fit for broadcasts.
- The match room reads as a professional workspace.
- The "Your turn" bar keeps the next action one tap away on every screen.
- Dark suits evening play.

**Weaknesses:**

- Dark and angular can feel cold over long sessions, and community features need warmth added.
- Cut corners need discipline: they're used on surfaces and buttons, never on avatars or charts.
- It's the closest of the three to the familiar "esports dark" look, so the identity has to come from the scorebug, lower-third and corner system, not from colour.

## Direction C — Clubhouse

The platform as the place your clan lives: conversations first, like a messaging app.

- **Look:** cool light surfaces, deep teal for the clan's own space, and tangerine only for live and "your move".
- **Type:** Archivo, with wide headings (`font-stretch: 125%`) and normal-width text.
- **Home:** a "Your move" card, a row of live and upcoming matches, and the conversations in their own column.
- **Match room:** the match _is_ a thread. System events are inline (game confirmed, both checked in), and an action card holds the room code and Report result. On mobile, reporting opens as a bottom sheet.

**Strengths:**

- Communication feels central.
- The most comfortable on a phone.
- The easiest for new players to understand.

**Weaknesses:**

- The least prestigious. It can read as a chat app with scores rather than a competition, and it's closest to generic social products.
- Brackets, standings and broadcasts need a stronger second language that this direction doesn't have yet.
- At 360 px the five-item floating nav is tight.

## Recommendation

**Direction B, with two things taken from C:**

1. **System events inline in the match chat:** check-ins, confirmations and referee decisions. This makes the chat the record of the match, not a side panel.
2. **The bottom-sheet report form on mobile:** the report is always one tap from the chat.

B best fits a premium, global competitive product. It also has a ready answer for broadcasting, which A and C would have to invent later.

Once a direction is chosen, the next step is to expand it to the tournament lifecycle (discovery to champions, with connected brackets on mobile), clan and player profiles, community and broadcast viewing, the broadcast control room, dispute cases and administration. That work is P02-06 and later, and the production design system changes only after approval.

## The rejected v2.1

`v2.1-rejected/` keeps the previous preview for reference.
