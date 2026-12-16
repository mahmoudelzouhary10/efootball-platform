# Implementation roadmap, version 3

- **Date:** 15 Dec 2026.
- **Replaces:** the order and release plan of `roadmap/K-implementation-roadmap-v2.md`. The detailed scope per phase (database, API, UI, security, tests) in K v2 still applies, except where this document changes it.
- **Status:** a proposal (O-4). Nothing is implemented until the owner authorizes it.
- **16 Dec 2026:** the phase order in §2 is replaced by [`backlog.md`](backlog.md) §1 (P01–P11). The release milestones in §3 still apply.

## 1. Owner rules this version follows

1. PWA and essential phone notifications ship **before the first real community pilot**.
2. Competitive integrity ships **before official ratings**.
3. Match Rooms, real-time chat, evidence, mutual confirmation and disputes form **one complete workflow** before any official competition.
4. Broadcasting stays a **major product domain of its own**. **Basic owner-controlled broadcasting is planned for the initial launch**, if technical validation and cost allow.
5. The English-only interface is migrated in two stages.
6. Spectator mode is never a dependency.

## 2. Development phases

| Phase | Name                                             | Main contents (changes from v2 in **bold**)                                                                                                                                                                                                                                     | Depends on                         | Size |
| ----- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ---- |
| 3A    | Platform foundations                             | Owner role, scoped grants, **permission matrix v2**, MFA, step-up, **governance Model A (cooling-off, notifications, break-glass)**, hash-chained audit, pg-boss, R2 driver and quarantine, pino and redaction, notification record, flags, `/api/v1`, **English-only stage 1** | O-4, O-45, O-40, O-11, O-8, O-111  | L    |
| 3B    | Design rollout and app shell                     | Approved English design on the existing screens, state components, **PWA manifest, service worker shell, install guide**, **English-only stage 2**, bidi and fallback font, low-end Android budget, **design of Match Room, chats, evidence, dispute and official screens**     | O-1                                | M–L  |
| 4     | Organizers and competition engine                | **Organizer tiers (Community, Verified, Official)** and verification, competitions, rule versions **with an evidence policy**, templates, registration, rosters, draw, fixtures, Game ID verification, logo review, multilingual search                                         | 3A, 3B, O-5, O-114                 | XL   |
| 5     | Real-time and notifications                      | WebSocket gateway, clan and competition chat, **web push, subscriptions, deep links, quiet hours, email for critical items**                                                                                                                                                    | 3A                                 | L    |
| 6a    | Match Rooms and results (1v1)                    | Room, check-in, scheduling, room details, match chat, submissions (open and blind), confirmation, evidence and **flags (hash, perceptual hash)**, finalization, disputes and dispute chat, deadlines, offline-safe submission                                                   | 4, 5                               | XL   |
| 6b    | Clan encounters                                  | Hidden lineups, game rooms, parent status, decider                                                                                                                                                                                                                              | 6a, O-12                           | L    |
| 7     | Appeals, corrections, sanctions, pilot readiness | Appeals, corrections and reconciliation, **platform escalation for Verified and Official events**, **sanctions taxonomy**, statistics and history, staff "tournament day" view, runbooks                                                                                        | 6a/6b, O-113                       | L    |
| 7B    | **Broadcast basics** (new)                       | Owner broadcast desk, YouTube session link and embed, real provider status, 4 overlay pages, emergency unpublish, spectator chat, operator checklist                                                                                                                            | 5, 6a, O-117, spectate test result | M    |
| 8     | Ratings and seasons                              | Glicko-2 ledger, **shadow mode first (provisional)**, Verified and Official events only (O-112), tiers, seasons                                                                                                                                                                 | 7 (integrity complete)             | L    |
| 9     | Professional broadcasting                        | Control room with multiple sources, graphics pack, intermission and technical screens, replay and highlight management, analytics, managed provider adapter (after O-34)                                                                                                        | 7B, O-34                           | XL   |
| 10    | Community                                        | Global chat, DMs, reports queue, follows and feed, editorial, prizes                                                                                                                                                                                                            | 5, moderators (O-31), O-32, O-48   | L    |
| 11    | Hardening                                        | Load tests at 2× the assumptions, security review, full runbooks, legal pages, account deletion and export                                                                                                                                                                      | all                                | M    |

## 3. Release milestones

Each milestone opens only when **every** acceptance criterion is measured and reported (actual numbers, not "done").

### R0 — Development milestones (internal, continuous)

| Milestone             | Acceptance criteria                                                                                                                                                                                                                                      |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1 — Foundations (3A) | All 168 existing tests green. New tests for MFA, step-up, cooling-off, break-glass, redaction and S10 framework pass. English-only stage 1: no `ar` route, `lang="en"` and `dir="ltr"` on every page, Arabic display names render in an end-to-end test. |
| D2 — Shell (3B)       | Lighthouse mobile performance ≥ 90 and accessibility 100 on public pages. axe: no serious or critical issues. Room JS ≤ 170 KB gzip. The PWA installs on Android and iOS.                                                                                |
| D3 — Engine (4)       | A 16-player bracket and an 8-clan group stage can be generated and published. S23 is green. No dead buttons.                                                                                                                                             |
| D4 — Real-time (5)    | 1,500 sockets and chat at 20 messages a second on staging, p95 delivery ≤ 1 s. S14 is green. A push arrives on one Android and one iPhone.                                                                                                               |

### R1 — Internal alpha (staff and testers only)

- **Opens after:** 6a, plus 5.
- **Who:** 10–30 invited testers, 1–2 staff officials, test competitions only.

**Acceptance criteria:**

- S1–S12, S15, S16, S19, S20, S22, S24, S25 and S26 green in CI.
- 2 complete test competitions (16 players each) run from draw to final with no database edits, and the reconciliation report shows 0 differences.
- At least 80% of test matches finalized with no staff action.
- Median time from match end to finalized result ≤ 15 min.
- Push test matrix passed on ≥ 1 Android and ≥ 1 iPhone.
- 0 room codes or secrets in captured logs (S24 log capture).

### R2 — Closed community pilot (for example EFSC, invite-only)

- **Opens after:** R1, plus 6b, 7, 7B (if O-117), and O-48 (terms, privacy, rules).
- **Who:** up to 300 invited players, real competitions, Community and Official tiers. **Official ratings stay off.**

**Acceptance criteria:**

- Everything from R1, plus S13 and S27–S30 green.
- Backup restore drill done and timed (RTO ≤ 2 h).
- Runbooks for tournament day, dispute backlog, failed jobs and incidents written and rehearsed once.
- 3–5 named officials, plus 1 appeal reviewer, on duty during events.
- Push opt-in: ≥ 60% on Android, ≥ 40% on iOS. At least 90% of confirmation requests acted on before the deadline.
- If 7B ships: ≥ 1 owner-authorized broadcast with real status shown, and an emergency unpublish tested.

### R3 — Public beta

- **Opens after:** R2 for at least 4 weeks, plus Phase 8 in shadow mode, Phase 10 (global chat and DMs with named moderators), and part of Phase 11 (security review).
- **Who:** open registration. Ratings visible as **provisional**.

**Acceptance criteria:**

- Pilot success measures met: > 90% of matches finalized with no staff action, median dispute resolution < 24 h.
- No result ever changed without an audit record.
- Load test at 2× the year-1 assumptions passed.
- Moderation response to reports < 12 h median.
- Shadow ratings: rating-ledger reconciliation shows 0 double entries. S21 green.
- No open critical security findings.

### R4 — Official competitive launch

- **Opens after:** R3 for at least 6 weeks, plus Phase 11 complete.
- **What changes:** official ratings are switched on for Verified and Official events; Verified organizer programme open; platform appeals live.

**Acceptance criteria:**

- Every S1–S32 scenario green.
- Integrity flag false-positive rate reported for 4 consecutive weeks.
- Appeal median time ≤ 72 h.
- ≥ 2 Verified organizers approved through the full process.
- Legal pages published.
- Availability ≥ 99.5% over the last 30 days of beta.

### R5 — Professional broadcasting expansion

- **Opens after:** Phase 9, plus O-34 answered if a managed provider is used.

**Acceptance criteria:**

- 4 consecutive weekly broadcasts with the graphics pack.
- 0 overlays showing a private field (overlay payload tests).
- Provider status matches real status in 100% of checked transitions.
- Interruption test: the match is unaffected (S18).
- Cost per broadcast reported against the cost model.

### R6 — Long-term expansion

- **Scope:** new formats (double elimination, Swiss, 2v2), series and circuits, Flutter app, monetization options (O-109), regional tables.
- **Each item:** starts only with its own approval and its own acceptance criteria.

## 4. Free owner actions that run in parallel now

1. The spectate test (checklist).
2. The letter to KONAMI (O-34).
3. Professional clearance for Fixtura, or a request for a second naming round.
4. The eFootball facts (O-18).
5. Naming officials and moderators.
6. The EFSC rule template text.
