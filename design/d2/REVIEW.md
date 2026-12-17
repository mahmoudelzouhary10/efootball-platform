# Direction D v2: production design candidate and review package

- **Date:** 17 Dec 2026.
- **Status:** a design candidate for O-1. **Not approved.** It doesn't authorize P02-06, and nothing here is in `apps/web`.
- **Where:** branch `design/exploration`, folder `design/d2/`. D v1 stays in `design/d/` as the "before".
- **Data:** every page is labelled as demonstration data.

**Build and check:**

```bash
cd design && python3 d2/build.py && node d2/capture.cjs
```

- `capture.cjs` is portable. It finds Playwright through `PLAYWRIGHT_DIR` or any `node_modules`, and uses `CHROME_CHANNEL` or the bundled Chromium.
- It screenshots all 28 pages at 360, 390, 430, 1024 and 1440, plus every prototype state.
- It asserts:
  - layout: no overflow, no bar overlap, one h1, amber only on "On air"
  - scores and time: score transitions in all 23 states, time zones
  - interaction: Escape and focus return, the broadcast delay, the keyboard (emulated), long mixed-direction names
- Results go to `capture-report.json`.

## 0. Corrections after the owner's O-1 review (17 Dec 2026)

O-1 is approved with these corrections. All of them are applied in `design/d2`.

| Correction | What changed |
|---|---|
| **One scenario drives the match** | Each state carries one game-1 status. The header tally, game rows, game 2 "Next", chat events and state text are all derived from it. The header can't say 0–0 while the text says 1–0 (asserted in all 23 states). |
| **Pending ≠ disputed ≠ confirmed** | A sent report is a dashed "2–1 · pending". A conflict is red "Reports differ". Only confirmed or referee-decided games get final-score styling and count, once. "You won" is removed; the review step says "Your report", both names, "Pending confirmation", "Series now 0–0". |
| **Draft, receipt and upload are three facts** | "Saved on this phone", "Received by the server (time)" and "Screenshot uploaded" are shown separately. A missing screenshot blocks confirmation even if the scores match. Missing reports and expired deadlines go to review, never to a win. |
| **Home headline** | An active player's h1 is the next match ("Gulf Masters R16 v Saud_GK"), with the stage and the local deadline; the greeting follows. |
| **Routine states are short** | The action comes first, and "What happened and what's next" sits behind an expander. Problem and dispute states stay open, with the case deadline in a red box. |
| **Private match chat in one tap** | A chat icon with an unread count sits in the task header. There's one bottom action bar. Labels are distinct: "Private match chat", "Dispute room · private case", "Public broadcast chat". |
| **Clan identity** | The clan's uploaded crest image, its name and TAG. Sides use one platform treatment for every clan: no club colour fields, no colour extraction. Competition covers keep their own art. |
| **Amber** | On air only. The scorebug's "G4 of 5" and "Awaiting opponent" are neutral. |
| **Owner-controlled broadcasts** | The control room has owner and operator views: select, authorize (reason + MFA), remove authorization, hide from the platform while live. Provider (YouTube Studio) controls are explained separately. Operators request and switch only within the owner-approved queue; a request publishes nothing. |
| **Final result graphic** | Disabled while game 4 of 5 is in progress, with the reason. Enabled when the match room marks the fixture final. |
| **Spoilers** | Official overlay updates wait the same 3-minute delay as the stream (asserted: a 21:44:00 confirmation appears at 21:47:00, not 21:46:59). The live page shows the fixture "as of the stream", with an opt-in for the latest results. |
| **Time** | Every timestamp is a full UTC instant. The browser formats it in the viewer's zone, with an accessible label and the UTC time in the title (asserted: 2026-12-17 21:00 UTC reads Thu 23:00 in Cairo and Fri 00:00 in Istanbul; the reschedule to 2026-12-18 is its own instant). |
| **Headings** | One meaningful h1 on every page, including clan, player, tournament, match and match-clan. |
| **Keyboard** | The fixed bars step aside while the composer is focused, and the focused field stays in view when the viewport shrinks. |
| **Trophies** | "Clean record" is removed (O-126 proposal: verified competition placements only). |

**Interactive prototype:**
- `match.html`: 23 lifecycle states.
- `report.html`: 6 report steps and failures.
- `home.html`: 5 user intentions.

A white "Prototype" panel switches between them. It's a review tool, not part of the product, and it's hidden in screenshots.

---

## 1. What changed from D v1, and why

| Problem in v1 (your review) | Change in v2 |
|---|---|
| It looked like a dark admin dashboard | **Club and competition colour carry the identity:**<br>- Kit-colour scoreboards in match rooms, clan and player headers.<br>- Generated competition cover art: organizer colours, pitch geometry and the name set large.<br>- Broadcast-style full-screen frames.<br>- A trophy cabinet. |
| Generic blue SaaS action colour | **Chalk-white primary buttons.**<br>- Signal teal is used only for "needs you" (ready, your turn, check in, report).<br>- Blue is gone from the system. |
| Too many bordered cards | **Panels lost their borders; tone separates surfaces.**<br>- Lists became flat rows.<br>- Section titles sit on the page, not in boxes. |
| Typography | **Archivo, a variable-width typeface:**<br>- 88% width for headlines.<br>- 66% width with tabular figures for scores.<br>- IBM Plex Sans stays for reading.<br>- Saira Condensed is dropped (it read as "generic esports"). |
| Amber meant both "on air" and "in progress" | **Amber means On air only.** "In progress" is neutral with a gamepad icon (§3). |
| Match states told you the status, not the consequence | **Every state answers three fixed questions:** What happened, What happens next, What you need to do. |
| Report sent in one tap | **Review step before sending**, with "You can't edit this after sending". |
| Evidence said "referees only" in one place and "both players" in another | **Shown consistently with a pending-decision marker.** The policy goes to you as O-125 (§5). |
| One home for everyone | **One home, with modules ordered by intention:** player, clan leader, spectator, organizer, community member. Same components, no separate product. |
| Times in UTC | **The viewer's time zone, labelled** ("Your time, Cairo GMT+2").<br>- UTC stays in the markup (`<time datetime>`) and shows on hover or long-press.<br>- This is what O-103 already approved; the Phase 02 screens still show UTC (see §13). |

**What I didn't change:**
- The hub and task screen split.
- One action bar on task screens.
- Hidden reports until both sides send.
- The private case room.
- The English-only interface with `dir="auto"` user content.

---

## 2. Screens

| Area | Pages (`design/d2/…`) |
|---|---|
| Public and discovery | `public.html`, `competitions.html`, `tournament.html`, `bracket.html` (knockout, groups and how each format is shown) |
| Home | `home.html` (`#player`, `#clan`, `#spectator`, `#organizer`, `#community`) |
| Matches | `match.html` (lifecycle prototype), `match-clan.html` (clan fixture), `report.html` (report flow) |
| Disputes | `dispute.html` (player), `dispute-referee.html` (assigned referee), `dispute-admin.html` (administrator) |
| Broadcast | `watch.html`, `live.html`, `control-room.html`, `graphics.html` |
| Community | `community.html`, `messages.html` (message requests), `discover.html`, `clan.html` (leader view), `player.html`, `rankings.html` |
| Phone and app | `notifications.html` (alert permission), `install.html`, `states.html` (offline, reconnecting, slow, deep link, loading, empty, error) |
| Operations | `organizer.html`, `admin.html`, `auth.html` |
| System | `components.html` |

The screenshots are in `design/d2/shots/`. Before-and-after sheets are in `design/d2/compare/`.

---

## 3. Design system

**Colour: each colour means one thing, and never alone.** Every state also has a word and an icon.

| Token | Meaning |
|---|---|
| chalk `#f3f5f1` | Primary action, scores |
| signal `#34d1c3` | Needs you: ready, your turn, links, focus ring |
| amber `#ffb000` | **On air, nothing else** |
| green `#5ccf74` | Confirmed, verified |
| red `#ff5c61` | Disputed, under review, errors, danger |
| gold `#e8c46a` | Referee decision, official tier, trophies |
| orange `#ff9b54` | Offline, close deadlines, unofficial broadcast data |
| grey | Scheduled, cancelled, waiting |
| dashed outline | Provisional: never looks like a score |

**The eleven canonical states**, also in `components.html`:

| State | Look | Icon | Meaning |
|---|---|---|---|
| Scheduled | grey fill | calendar-clock | Has a date; nothing to do |
| Ready | teal fill | zap | Check-in or room open: act now |
| In progress | neutral outline | gamepad | Both joined; the platform doesn't see the game |
| Report needed | teal fill | clipboard-pen | This player must report |
| Awaiting opponent | teal dashed | hourglass | This player is done; the other isn't |
| Disputed | red fill | triangle-alert | Reports differ; a case opened |
| Under review | red outline | scale | A referee is handling it (also no-show, disconnect, appeal) |
| Confirmed | green fill | circle-check | Both reports agreed; counts |
| Referee decision | gold fill | gavel | Decided with a reason; counts; appealable |
| Cancelled | grey, struck through | circle-slash | Won't be played |
| On air | solid amber + dot | — | Owner-selected and live |

**Type:**
- Archivo variable: headlines at 800 weight and 88% width; scores at 66% width with tabular figures.
- IBM Plex Sans: everything you read.
- IBM Plex Sans Arabic: the fallback for user content.

Both are open-source (OFL). Adopting them in the product is a P02-06 dependency decision.

**Shape:**
- 10 px controls, 14 px panels.
- The cut corner appears only on the broadcast scorebug.

---

## 4. Responsive and accessibility specification

**Layout:**
- Breakpoints at 1100 px and 760 px.
- Checked at 1440, 1024 (tablet rules), 430, 390 and 360.
- No horizontal page overflow on any page. The shooter checks every page and every state.

**Mobile bars:**
- **Hub screens** show the bottom nav (64 px).
- **Task screens** (match, report, case) hide it and show a back button, the task title and one action bar (72 px).
- Never both bars. Bottom padding is `bar height + env(safe-area-inset-bottom)`.

**Virtual keyboard:**
- The page uses `interactive-widget=resizes-content` and `viewport-fit=cover`.
- The composer and the sheet's send button stay above the keyboard.
- Inputs are ≥ 16 px, so iOS doesn't zoom.

**Long and multilingual text:**
- Names wrap to two lines in headers and truncate in rows; competition titles wrap and never truncate.
- All user content is `dir="auto"` or `<bdi>`.
- Tested with Arabic, Japanese and a 29-character username.

**Touch and focus:**
- Targets are ≥ 44 × 44, and the score counters are 48 × 48.
- The focus ring is 3 px teal with a 2 px offset.
- The skip link comes first.

**Semantics:**
- One `h1` per page and headings in order.
- Landmarks: header, nav (main and bottom), main.
- Tabs use `role=tablist`; the current nav item uses `aria-current`.

**Live updates:**
- The match state panel is `aria-live="polite"`, as are chat lists.
- A new case or "check-in open" announces once.

**Contrast:** body text ≥ 4.5:1 on every surface; large scores ≥ 3:1.

**State is never colour alone:** a word and an icon on every chip, and dashed outlines for provisional values.

**Sheets:**
- Focus moves to the title and is trapped inside.
- Escape closes, and focus returns to the trigger.

**Motion:**
- Only the skeleton shimmer and the card lift on hover.
- `prefers-reduced-motion` stops all animation.

**Time:**
- Shown in the viewer's time zone, using the browser's `Intl` zone, with a visible zone label.
- `<time datetime="…Z">` carries UTC, and the UTC time is the `title` (hover or long-press).

**Security in the interface:**
- Room details are masked until "Reveal", never in a URL or a notification, and hidden from everyone after the match is final.
- Onboarding says the platform never asks for KONAMI credentials.

---

## 5. Evidence and dispute consistency (needs your decision: O-125)

**What the approved register says:**
- AC-17/18: evidence is stored as the original file with a hash; "access only to the participants and the assigned officials".
- O-23: retention is archive + appeal window + 90 days.
- O-25: blind mode for clan encounters and knockouts.
- O-24: one screenshot from each side.

**The gap:** "participants" doesn't say whether the **opponent** sees your evidence, or when. D v1 contradicted itself because the policy doesn't exist yet.

**Options:**

| | Rule | For | Against |
|---|---|---|---|
| **A (recommended)** | Uploader and assigned referee see it at once. The **opponent sees it only after both reports are in** (and so in any case). Admins see it only with a written reason and an MFA code, and both players see that an admin looked. | Fits AC-17 ("participants") and blind mode. Each side can challenge forged evidence. Admin access is accountable. | Screenshots can show private things (friend lists, chat), so the upload screen must say "the opponent may see this". |
| B | Uploader and referees only; players never see each other's evidence. | Most private. | Players can't contest forgery themselves. More work for the referee, and less trust. |
| C | Both players see all evidence immediately. | Simple. | **Breaks blind mode** (a screenshot shows the score). Not recommended. |

**Whichever you choose:**
- **Identity-verification evidence** (Game ID, built in P02-04) is a **separate store** with platform reviewers only. It never appears in match cases.
- **Audit:** every view of evidence is an audit entry (who, when, which file). Replacing or deleting evidence needs authorization (AC-18).
- **Retention:** as O-23. Longer only while a case or fraud review is open.

**Three role experiences**, designed for option A and marked with "decision O-125" wherever the policy shows:

| Role | Page | What they can do |
|---|---|---|
| Player | `dispute.html` | Sees both reports, the deadline, how the case runs, and the private conversation. Adds evidence. |
| Referee | `dispute-referee.html` | Gets a conflict-of-interest confirmation first.<br>Sees both claims with hashes and capture metadata (advisory, never proof).<br>Has the timeline and a decision form that requires an outcome, the rule and a written reason; it's confirmed with an MFA code. |
| Admin | `dispute-admin.html` | Oversight: reassign, escalate, extend.<br>Evidence is hidden by default and needs a reason to open.<br>Access and audit log, retention. |

---

## 6. Match lifecycle walkthrough (`match.html`)

Every state shows a state chip, a step bar (Scheduled → Check-in → Room → Play → Report → Result), the three-line explainer, and one action bar.

| # | State | What the player is told (summary) | Primary action |
|---|---|---|---|
| 1 | Scheduled | Date, check-in window, countdown in their time zone | Remind me · Reschedule |
| 2 | New time proposed | The original time stands unless they accept; silence never accepts | Accept · Decline · Counter |
| 3 | Check-in open | Window and closing time; read the match settings (from the competition's rules) | Check in |
| 4 | Waiting for opponent | A no-show report opens a case, never a win | Nudge · Message |
| 5 | You host | Create the room in eFootball, enter the number and password | Send details |
| 6 | Room ready (guest) | Masked details, Reveal, Copy, "Can't find the room" | I've joined |
| 7 | In progress | The platform can't see the game; nothing is recorded until both report | Report · Problem |
| 8 | Report needed | The opponent has reported; their score is hidden until you send | Report result |
| 9 | Awaiting opponent | Your 2–1 is "sent", not a score. Silence isn't agreement; the referee reviews | Wrong score? |
| 10 | Offline, queued | Saved on the phone, sends when online with the app open; not on time until it arrives | Try now |
| 11 | Upload failed | The score is safe and on time; the screenshot is still required | Retry upload |
| 12 | Confirmed | Both agreed; counts; correction window per the rules | Next game |
| 13 | Reports differ | Case opened automatically, nothing counts | Open case |
| 14 | No-show | The referee checks the check-in log and chat; not a win | Open case |
| 15 | Disconnection | Who, minute and score; what follows is the competition's rule | Replay room · Referee |
| 16 | Wrong opponent | Stop, don't play, add User Details | Add screenshot |
| 17 | Wrong settings | Before kick-off: recreate. After: the referee decides | Send details |
| 18 | Wrong score sent | The sent report is unchanged and both versions are kept; only the referee corrects | Add screenshot |
| 19 | Deadline passed | The referee reviews; a missing report is not an automatic loss either | Open case |
| 20 | Referee reviewing | Evidence deadline, then a decision with a reason | Open case |
| 21 | Referee decision | Decision, reason and rule; one appeal within the window | Next game · Appeal |
| 22 | Appeal | A different referee; the decision stands meanwhile | Add statement |
| 23 | Cancelled | Consequence per the competition's rules, shown when the organizer acts | Bracket |

**Rules every state follows:**
- **Silence never decides.** No automatic wins, and no "agreed by default".
- **Unconfirmed scores** are dashed ("2–1 sent", "Playing", "so far · not final").
- **No auto-detection claims.** "The platform can't see the game" is said where it matters.
- **Rules come from the competition.** Every rule is cited from the competition's rule set ("Gulf Masters rules v2 §5.2"); none is hard-coded.

The clan fixture (`match-clan.html`) uses the same states per game. The fixture is final only when every game the competition's rules require is confirmed.

---

## 7. Dispute lifecycle walkthrough

1. **Opened automatically.** Opened when reports differ, a report is rejected (O-26), or a no-show, disconnect, wrong opponent or wrong settings is reported. Both players see the case ID and the deadline at once.
2. **Assigned.** The dispute queue assigns a referee with no conflict of interest (AC-24). If none is available, it goes to the dispute team (O-28).
3. **Evidence window.**
   - The players add files and an account.
   - The referee can ask for more, which extends the deadline and is shown to both.
   - Visibility follows O-125.
4. **Decision.** An outcome from the competition's rules (confirm a score, replay, forfeit on evidence, void), with the rule cited and a written reason. It's confirmed with MFA and audited.
5. **Effect.**
   - The decision counts at once (gold state).
   - Standings and the bracket update in one transaction (AC-27, AC-28).
6. **Appeal.**
   - One per player within the competition's window.
   - Heard by a different official; the decision stands meanwhile.
   - Verified and Official events can escalate to the platform (O-104).
7. **Closed.** Kept for the O-23 retention period. The case conversation is retained with its evidence.

---

## 8. Broadcast lifecycle walkthrough

1. **Selection.** Only the owner authorizes matches. Operators see the authorized queue and can "Request a match", which asks the owner and puts nothing on air.
2. **Scheduled.** The match appears on the Watch schedule with a countdown and "Remind me".
3. **Starting soon.** A full-screen frame with both clubs and a countdown in the viewer's time.
4. **On air.**
   - Program and preview, the scorebug and the casters' lower third.
   - Health panel: ingest, dropped frames, source, the provider's own status.
   - YouTube Live in Stage A (free); 3-minute delay (O-37).
5. **Two kinds of score on screen:**
   - **Fixture score:** official and read-only. It comes from confirmed and referee-decided games in the match room.
   - **In-game score:** typed by the operator, labelled "Unofficial, set by the broadcast team", and cleared at game end. It never feeds results.
   - Viewers see the same explanation under the player.
6. **Intermission and technical difficulties.** Frames that say results are unaffected by the stream.
7. **Final result.** The frame is enabled only when the fixture is final in the match room.
8. **Switching.** Only between authorized matches.
9. **Ending.** "End broadcast" stops the program. Nothing on the broadcast side can change a result.
10. **Replays.** An archive on Watch, using links and embeds only until KONAMI's guidance (O-42, O-34).

**Low bandwidth:**
- "Scores only, no video" mode.
- The YouTube embed picks its own quality, so I don't promise a data-saver mode we can't control.

---

## 9. Community, mobile and PWA review

**Privacy boundary per conversation**, shown as a tag on every conversation:

| Conversation | Who reads it |
|---|---|
| Global, Match talk | Public, moderated |
| Competition | Registered clans and players |
| Clan | Members |
| Match | Two players and the referee |
| Case | Two players and the assigned referee; admins only with a reason |
| Broadcast | Public, slow mode, moderators |
| Direct messages | Strangers arrive as **message requests** (accept, decline, block, report), as O-32 already proposes |

- **Moderation:** every message has Reply, Report and Block. Hidden messages leave a neutral marker.
- **Why people come back without matches:**
  - live and upcoming broadcasts
  - results and milestones
  - clans recruiting at your rating
  - player and clan discovery by region, language and rating
  - rankings and trophy cabinets
- **PWA:**
  - `install.html` uses the same system.
  - The alert permission is asked only after value ("You registered for 2 competitions") and only from a tap.
  - Critical alerts also go by email.
  - A missed alert never counts against a player.
  - Push stays a **pilot gate**, as roadmap v3 says; it's not postponed.
- **Offline and slow connections** (`states.html`):
  - an offline banner with the last-seen time
  - reconnecting, then back online with "your report was sent at…"
  - upload progress with a retry
  - the deep link returns you to the same screen after sign-in

---

## 10. Remaining product decisions

| ID | Question | My recommendation |
|---|---|---|
| **O-1** | D v2 as the visual direction | **Approved 17 Dec 2026 with the corrections in §0.** P02-06 authorized. |
| **O-125** | Match evidence visibility. **Owner's proposal, pending:** keep the original and its hash; warn before upload; after both reports are locked, the opponent may see only a privacy-screened copy of the result when needed for a challenge; originals stay with the uploader and the assigned referee; exceptional admin access needs a reason, fresh MFA and notice to both players; a missing second report never unlocks evidence; Game ID evidence stays separate. | Pending owner approval |
| **O-126** | Achievement catalogue. **Owner's proposal, pending:** verified competition placements only; "Clean record" removed from launch examples. | Pending owner approval |
| **O-127** | Rescheduling. **Owner's proposal, pending:** one proposal per side until three hours before kick-off, a documented exception for late fixtures, only explicit acceptance moves the match, organizer overrides logged. | Pending owner approval |
| **O-128** | Correction and appeal windows. **Owner's proposal, pending:** configurable 24-hour defaults; shorter windows for fast knockouts published before registration, with the effect on downstream rounds specified. | Pending owner approval |
| **O-18** | In-game facts (§11) | Answer the four questions |
| **O-123** | Releasing a squatted Game ID. **Owner's proposal, pending:** after a successful claim, an independent owner or authorized second reviewer, a reason and fresh MFA; revoke the old claim and reserve the ID for the claimant atomically, pending normal verification; keep historical results for review; fraud adjudicated separately. | Pending owner approval |
| O-31 | Named moderators | Global and broadcast chat shouldn't open before moderators are named. Competition, clan and match chat can come first. |
| O-106 | One-evening spectator-mode test | Still needed: the broadcast source in the control room assumes a spectator phone. |

---

## 11. O-18: the exact questions

The live Game ID challenge is built and switched off until these are answered.

| # | Question | Why it matters | Recommended assumption until answered |
|---|---|---|---|
| 1 | When another player opens your **User Details** (from Match History or a friend match), does it show your **team name** and your **13-digit User ID**? | The live challenge needs a reviewer to see the code next to the User ID, inside the game. | Recording fallback only (already built) |
| 2 | What is the **team-name length limit**, and which characters does it allow? | The challenge code must fit (it's 7 characters today, configurable). | 7 Latin letters and digits |
| 3 | Does a **friend search** result show the team name or the User ID? | It's a quicker check than playing a match. | Not relied on |
| 4 | In a **Friend Match room**, what does the guest have to enter (room number, password, both)? And does the result screen show **both usernames and the score** on one screen? | The room details fields and the evidence standard (REC-050) depend on it. | Two fields, number and password, as designed |

**Options for each:**
- **Confirmed** → switch on the live challenge (`GAME_ID_LIVE_CHALLENGE_ENABLED`) after a staging test.
- **Not confirmed** → keep the recording fallback.

**Consequence of waiting:** verification works, but every verification needs a recording review. That's slower for reviewers and less convenient for players.

---

## 12. O-123: the exact question

**The situation:**
- A squatter holds an active claim on someone else's Game ID.
- The real owner proves ownership in a conflict, and the conflict is upheld.
- Today the system can revoke the squatter's verification or make them verify again. Nothing moves the ID to the real owner.

**Questions:**
1. After an upheld conflict, who gets the ID, and is it automatic?
2. What happens to the squatter's results played under that ID?
3. Is the squatter penalized?

| Option | What happens | Consequences |
|---|---|---|
| **A (recommended)** | The reviewer who upheld the conflict releases the ID with a reason and an MFA code. The squatter's claim moves to "revoked (conflict)", and the claimant's request moves to Pending verification, so they still pass the normal challenge. Results the squatter played stay in history, flagged for organizer review. A deliberate squat goes to O-108 (fraud suspension, appealable). | The real owner gets the ID within one review and never without proving it. History is never rewritten. It needs one new state transition and a two-step audit. |
| B | Released automatically when the conflict is upheld, with the claimant verified at once. | Fastest, but a single reviewer mistake hands over an identity with no second check. |
| C | Manual handling by an admin outside the flow. | No new code, but no audit trail in the verification history, and it's inconsistent across cases. |

**Consequence of not deciding:** a squatted ID stays locked. The real owner can't enter competitions that require a verified Game ID.

---

## 13. Assumptions and unresolved dependencies

- **No KONAMI integration.** The platform never sees a game. Every result comes from players or referees.
- **Spectator mode** for broadcasts is unverified (O-106). Without it, the source is a player's or caster's screen capture.
- **Streaming:** Stage A uses YouTube Live (free) and an embed. No paid provider. The embed controls quality.
- **Push on iPhone** works only from the installed web app; there's no background sync, so queued reports send only while the app is open. The EU behaviour is untested.
- **Offline queue:** IndexedDB with an idempotency key, as already designed. Not built yet (phase 6a).
- **Time zone** comes from the browser. The profile can override it later.
- **The Phase 02 screens still show UTC** labels. Switching to the viewer's time zone (O-103) is part of P02-06.
- **`color-mix()` in the scoreboard bands** needs Chrome 111+ or Safari 16.2+. P02-06 needs a plain fallback colour for older Android WebViews.
- **Fonts:** Archivo and IBM Plex are new self-hosted files. They're a P02-06 dependency decision, with no external service.
- **Server-side work the design needs:**
  - **Match room:** the state machine, the explainer copy keyed by state, real-time updates (phase 5) and the evidence pipeline (phase 6a).
  - **Competitions:** competition rule sets that hold match settings, deadlines, windows and disconnection rules (phase 4).
  - **Moderation:** message requests and moderation tools (phase 10).
- **Capture metadata and perceptual hashing are advisory signals for referees.** They're never shown as proof.

---

## 14. Where I'd push back on the brief

1. **Broadcasting shouldn't pull the match room off the critical path.**
   - The match room, disputes and push decide whether players leave WhatsApp.
   - Broadcast basics (7B) still depend on the spectator test you haven't run (O-106).
   - Run it before investing in the control room beyond the design.
2. **"Daily destination" needs moderators before it needs features.** A global chat without named moderators (O-31) is a risk, not a feature. Launch competition, clan and match conversations first.
3. **23 match states is a lot of copy to keep correct.** It's worth it only if the explainer text lives with the server's state machine, so each state has exactly one source. I recommend that for implementation.
4. **Opponent-visible evidence (O-125 option A) has a privacy cost.**
   - Screenshots can show friend lists or messages.
   - The upload screen must say so, and a crop tool is worth considering after the pilot.
5. **Two time zones matter when scheduling across regions.** Show the opponent's local time next to yours in reschedule proposals; M-review already proposed this. v2 shows only yours, so this is an open refinement.

---

## 15. Final design approval checklist

- [ ] Identity: reads as a competitive football platform at a glance (home, tournament, match, watch, player)
- [ ] Amber appears only on "On air" everywhere
- [ ] All eleven states are distinguishable in greyscale (word + icon)
- [ ] Each of the 23 match states explains what happened, what's next and what to do, with one clear action
- [ ] No screen implies an automatic win, a default agreement or automatic game detection
- [ ] Unconfirmed scores always appear dashed or "so far · not final"
- [ ] The report flow has a review step and the "can't edit" warning
- [ ] Evidence visibility decided (O-125), and copy updated to match
- [ ] Player, referee and admin case views reviewed
- [ ] Broadcast: owner-only selection, read-only official score, labelled unofficial in-game score
- [ ] Conversation privacy tag on every conversation type
- [ ] Mobile at 360/390/430: no overlap between bars, nothing under the keyboard, long names hold
- [ ] Local times with a zone label; UTC available on hover or long-press
- [ ] Persona homes: each intention sees its first need in the first screen
- [ ] O-18, O-123, O-126 to O-128 answered or deferred knowingly
- [ ] Explicit approval of D v2 → then, and only then, P02-06 planning
