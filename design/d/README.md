# Direction D — Competitive Arena (internal name)

A refinement of A, B and C per O-1. It is a design exploration only, kept outside the production
app. Nothing here changes `apps/web`, adds a dependency to the product, or introduces a business
rule. Every rule shown on these screens comes from the decision register (O-numbers below). The
screens only reflect those rules; the server enforces them.

Build and shoot:

```bash
cd design && python3 d/build.py      # writes d/*.html
node d/shoot.cjs                     # d/shots/*.jpg at 1440 and 390 (+360/430 on task screens); reports overflow and bar overlap
```

## What came from where

| Source | What D keeps |
| --- | --- |
| B Broadcast | Condensed display type for headlines and scores, the scorebug and lower third, amber reserved for on-air, Watch as a top-level section |
| C Clubhouse | Hub and task screens on mobile, the report bottom sheet, chat with match events inline, one action bar |
| A Matchday | Fixture rows (time, both sides, score, status), the stepper, structured tables, a clear hierarchy |

What D drops: navy gradients (now a neutral graphite with three surface steps), clipped corners
everywhere (only broadcast graphics keep them), neon, decorative cards, and type used for
everything (condensed type is display-only, and body text is IBM Plex Sans).

## Screens (desktop 1440, mobile 390)

| # | Screen | File |
| --- | --- | --- |
| 1 | Public homepage | `public.html` |
| 2 | Signed-in homepage | `home.html` |
| 3 | Competition discovery | `competitions.html` |
| 4 | Tournament overview | `tournament.html` |
| 5 | Bracket and standings | `bracket.html` |
| 6 | Individual match room (best of 3, game 1 under review) | `match-individual.html` |
| 7 | Clan match room (5 independent games) | `match-clan.html` |
| 8 | Result submission (bottom sheet), plus the states after sending | `report.html`, `report-states.html` |
| 9 | Private dispute room, case A-121 | `dispute.html` |
| 10 | Global community chat | `community.html` |
| 11 | Direct messages | `messages.html` |
| 12 | Clan profile | `clan.html` |
| 13 | Player profile | `player.html` |
| 14 | Global rankings | `rankings.html` |
| 15 | Live broadcast viewing | `watch.html` |
| 16 | Broadcast control room | `control-room.html` |
| 17 | Organizer dashboard | `organizer.html` |
| 18 | Platform administration | `admin.html` |
| 19 | Notifications | `notifications.html` |
| 20 | Authentication and onboarding | `auth.html` |
| — | Component library | `components.html` |

All data is invented for the demonstration and is labelled that way on every page.

## Tokens

| Token | Value | One meaning |
| --- | --- | --- |
| `--bg` | `#0f1114` | Page ground |
| `--s1` / `--s2` / `--s3` | `#16191e` / `#1d2128` / `#272c35` | Panel / raised part or input / hover and pressed |
| `--line` | `#2f3540` | Borders and dividers |
| `--live` | `#ffb21a` amber | Broadcast only: on air, live chat |
| `--act` | `#4d8dff` blue | Your turn, primary action, links, focus |
| `--ok` | green | Confirmed result, verified |
| `--bad` | red | Reports differ, dispute, error, danger |
| `--gold` | gold | Referee decision, official tier, achievement |

- **Type:**
  - Saira Condensed for display: h1 40, h2 22, scores 40 to 96, tabular numbers.
  - IBM Plex Sans for text: 15/1.5 body, 13 small.
  - IBM Plex Sans Arabic as the fallback for user content.
- **Shape:** 10 px radius on panels and controls. The `.cut` corner appears only on the scorebug and lower third.
- **Spacing:** a 4-based scale (`--s-1` 4 … `--s-7` 48).

## Integrity rules as the interface shows them

- **Unconfirmed results never look like scores.** A sent report shows as a dashed "2–1 sent" or
  "Playing" badge, never in score type.
  - An in-progress clan total is labelled "games won so far · not final".
  - Standings, brackets and rankings say they read only confirmed and referee-decided results.
- **Four distinct states:**
  - sent (blue, dashed)
  - reports differ (red, case opened)
  - confirmed (green)
  - referee decision (gold, with an appeal note)

  A missing report goes to the referee; it never makes the other player the winner ("silence never wins").
- **Hidden until both reports are in.** The report sheet always says the opponent won't see your
  report until they send theirs. The dispute room shows both reports only once both exist.
- **Conflicts open a private case automatically.**
  - The case room is separate from the match chat, limited to the two players and the referee.
  - It has an evidence deadline and one appeal each, decided by a different referee.
- **Clan fixture vs individual series.**
  - A clan fixture is a list of independent games, and every game is played, per the demo rules v1.2. The fixture is final only when all games are confirmed.
  - An individual series says "best of 3 · first to 2" and marks game 3 "if needed".
  - Early completion of a clan fixture is not assumed anywhere. If approved rules ever allow it, it is shown only when the competition's rules say so.
- **In progress ≠ on air.**
  - "In progress" is a pulsing neutral-amber outline chip.
  - "On air" is the solid amber chip, used only for matches the owner selected for broadcast.
  - The control room says that operators can't add matches.
  - The score overlay uses confirmed results only: there is no in-game data feed, so a game in play shows "On air", not a score.

## Mobile layout rules

- **Hub screens** (Home, Compete, Matches, Watch, Community) show the 5-item bottom nav (64 px).
  Profile is the avatar, notifications are in the top bar.
- **Task screens** (match room, case, report) hide the bottom nav and show a back button, the
  task title and one action bar (72 px). The two fixed bars never appear together; the shooter
  checks this on every screen.
- **Padding:** content pads by `--nav-h` or `--bar-h` plus `env(safe-area-inset-bottom)`.
  The viewport uses `viewport-fit=cover, interactive-widget=resizes-content`, so the keyboard
  resizes the page and the composer and report button stay visible above it.
- **The match room puts the required action first.** On phones it splits into "Your game / Chat / All
  games" tabs. The action bar always holds the one action the match state needs: report,
  check in (disabled until it opens), or add evidence.
- **Long text:**
  - Long names wrap to two lines in match headers and truncate with an ellipsis in rows.
  - Wide tables scroll inside their panel; low-priority columns hide below 760 px.
  - Every user-generated string is `dir="auto"` or `<bdi>`.
- **Checked widths:** 1440, 390, 360 and 430 (task screens). There is no horizontal page overflow at any of these.

## Interaction states

| Component | States |
| --- | --- |
| Button | default, hover (one surface step lighter), pressed (darker, 1 px down), focus (3 px blue ring, 2 px offset), disabled (45%, no pointer), loading (label kept, spinner inside, `aria-busy`) |
| Score counter | − disabled at 0, + up to 99; the value is an `<output>` announced on change |
| Report sheet | closed, open (focus to title, trapped, Esc closes, focus returns to "Report result"), sending, sent (becomes the "sent" state), error (inline under the counter) |
| Fixture or game row | scheduled, your game (blue inset bar), playing, sent, reports differ, confirmed, referee decision |
| Message | sending (60% opacity), sent, failed (red retry link), reported or hidden (by moderators) |
| Field | default, focus, filled, error (red border, message under the field linked by `aria-describedby`), disabled |
| Lists | loading (skeleton in the same shape), empty (what to do next plus one action), error (what failed plus retry) |

## Accessibility

- **Contrast:** text on every surface meets WCAG 2.2 AA (body ≥ 4.5:1, large score type ≥ 3:1).
  State is never colour alone: every chip has an icon and a word.
- **Targets and focus:**
  - Touch targets are at least 44 × 44, including the counters, icon buttons and nav items.
  - Visible focus on everything; a skip link first; headings in order (one h1 per screen).
- **Landmarks:** header, nav (labelled main or bottom), main and aside. The bottom nav marks the current item with
  `aria-current="page"`, and tabs use `role="tablist"` and `aria-selected`.
- **Live regions:** chat and match events use `aria-live="polite"`; a new dispute or "your game is ready" uses an
  assertive status, once.
- **Motion:** only the in-progress pulse and the skeleton shimmer. Both stop under
  `prefers-reduced-motion`.
- **Security in the interface:**
  - The room code is hidden until "Show" and never placed in a URL.
  - Onboarding says the platform never asks for a KONAMI password, login, email password or code.
  - Evidence is labelled as visible to referees only.

## Not decided here (needs the owner)

- Approval of D itself (O-1). P02-06 stays blocked until then.
- Whether clan fixtures may ever end early (D shows "every game is played"; no rule assumes otherwise).
- Fonts are open-source (OFL) and self-hosted through `@fontsource`. Adopting them in the product is a
  dependency decision for P02-06.
