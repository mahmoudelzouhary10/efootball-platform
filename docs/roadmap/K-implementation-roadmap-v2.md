# K. Implementation roadmap — version 2

> **What changed from v1:**
>
> - The English-only decision is applied (Phases 3A and 3B).
> - §A lists owner actions that cost nothing and should start now.
> - §B lists what the strategic review would add to each phase, **if approved**.
> - §C covers expansion after launch.
> - The phase order is unchanged.
> - v1 stays at `claude/plan/G-implementation-roadmap.md`.

**Status:** a proposal for the owner's approval. No phase starts without it.

**Working rules for every phase:**

- Phases 1 and 2 are done on `main`.
- Each phase runs on its own branch, `phase/N-name`, and is merged only with the owner's explicit authorization.
- Each phase ends with the report defined in Part 10.

**Complexity scale:** S up to 1 week · M 1–2 weeks · L 2–4 weeks · XL 4+ weeks. These are effort estimates for one engineer with Claude, not calendar promises.

**Order:**

| Phase | Name                                                            | Complexity | Depends on                                        |
| ----- | --------------------------------------------------------------- | ---------- | ------------------------------------------------- |
| 3A    | Platform foundations                                            | L          | O-45, O-46                                        |
| 3B    | Design system rollout (runs alongside 3A)                       | M          | B1 (design approval)                              |
| 4     | Organizers and the competition engine                           | XL         | 3A, 3B                                            |
| 5     | Real-time messaging core                                        | L          | 3A                                                |
| 6     | Match Rooms, results, evidence, disputes                        | XL         | 4, 5, 3A                                          |
| 7     | Appeals, corrections, statistics, pilot readiness               | L          | 6                                                 |
| —     | **Pilot milestone**: invite-only competitions, for example EFSC | —          | after 7                                           |
| 8     | Ratings, rankings, seasons, achievements                        | L          | 7                                                 |
| 9     | **Live streaming and the Broadcast Center**                     | XL         | 5, 6, the owner role, KONAMI answer (for Stage 2) |
| 10    | Community, global chat and DMs, content, prizes                 | L          | 5, 8, policies                                    |
| 11    | Public launch hardening                                         | M          | everything before it                              |

**Why this order:**

- Competition foundations come first, followed by Match Rooms and integrity, as Part 10 asks.
- Phase 5 comes before Phase 6 because a Match Room without chat fails the "no WhatsApp" goal.
- Appeals come before the pilot because a pilot without a correction path would break principle 4 the first time a decision is wrong.
- Global chat and DMs come late because they need moderators and legal policies, and the competition flows do not depend on them.

---

## Phase 3A — Platform foundations (L)

**Scope:**

- **Owner and roles:**
  - The owner role.
  - Scoped role grants.
  - The remapped permissions (E §1).
  - Admin users and roles UI.
- **MFA:**
  - TOTP MFA and recovery codes, required for privileged roles.
  - The step-up guard.
- **Jobs:**
  - pg-boss: a worker process, the enqueue-in-transaction helper, singleton keys, dead-letter handling.
  - The job dashboard.
- **Storage:**
  - An S3/R2 driver for the existing `Storage` port.
  - Public, private and quarantine buckets.
  - Presigned upload, a scan-and-promote job, signed downloads.
  - Orphaned upload cleanup.
- **Logging and monitoring:**
  - pino structured logs with request IDs and the redaction list.
  - Error tracking.
  - Basic metrics.
  - `/health` checks for the database, Redis and the queue.
- **Notifications:** the notification record and an in-app list. The bell polls once on page load; live delivery comes in Phase 5.
- **Feature flags.**
- **Staging:** a staging deployment on the chosen host, with a pipeline that deploys `main` to staging. Production is not deployed.
- **Fixture isolation:** seed scripts refuse to run in production, and preview routes are confirmed absent from `main`.
- **English-only, step 1 (O-102):**
  - next-intl set to the single locale `en`, with no prefix; `/en/*` redirects with a 301.
  - `ar.json` deleted, `dir="ltr"` fixed, the language switch removed.
  - Emails rewritten in English.
  - The end-to-end tests that assert `lang="ar"` and `dir="rtl"` are updated in the same change.

**Depends on:** approval of O-45 (pg-boss), O-46 (hosting), O-47 (scanner) and O-40 (MFA).

**Database:** `role_grants`, `platform_owner`, `mfa_factors`, `mfa_recovery_codes`, `notifications`, `notification_preferences`, `feature_flags`, the pg-boss schema, and `media` columns for bucket and status.

**API:**

- `/auth/mfa/*`
- `/admin/users`
- `/admin/roles`
- `/admin/jobs`
- `/admin/flags`
- `/media/uploads` (presign)
- `/notifications`

**UI:**

- Account security: MFA enrolment, recovery codes, sessions.
- Admin: users, jobs, flags, health.
- Notification list.

**Security:**

- MFA secrets encrypted.
- Step-up within 10 minutes.
- Redaction test.
- Upload types checked from the bytes.
- Signed URLs valid for 5 minutes.

**Tests:**

- MFA enrolment, login and step-up.
- Role grant permissions.
- Job idempotency (S10 framework).
- Redaction (S24 framework).
- Upload quarantine: an infected test file is rejected.
- Migration safety on a copy of staging.

**Acceptance:**

- An admin action without step-up gets 401 `STEP_UP_REQUIRED`.
- A job run twice has one effect.
- A known secret never appears in captured logs.
- Staging deploys from CI.

**Risks:**

- The scanner's memory needs on small hosts.
- Getting MFA recovery wrong locks people out. Recovery codes and an owner recovery runbook cover it.

## Phase 3B — Design system rollout (M, runs alongside 3A)

**Scope:**

- Apply the approved direction to the 17 existing screens and the shared components.
- Cut the installed font families to the approved set: a Latin UI family, plus an Arabic-capable fallback for user content only.
- **English-only, step 2:** replace next-intl with plain English strings screen by screen, remove the `[locale]` segment, and remove the dependency once no screen uses it.
- Bidi isolation for all user text (`dir="auto"`, `<bdi>`).
- State components: empty, error, 403, offline, deadline, pending, dispute.
- Accessibility pass.
- Lighthouse and axe in CI.

**Depends on:** B1, the owner's approval of the design.

**Database and API:** none.

**Tests:**

- Every existing end-to-end test stays green.
- Visual checks in English at 1440 and 390, including Arabic user content (names, chat) for bidi isolation.
- axe: no serious or critical issue.
- Lighthouse mobile at or above the NFR-3 budget.

**Risks:** rework if the direction changes again. The approval gate exists to prevent that.

## Phase 4 — Organizers and the competition engine (XL)

**Scope:**

- **Organizers:** organizer application → review → verified organizer.
- **Competitions:** create, rule versions with critical-rule approval, lifecycle (D §1), stages, staff appointment.
- **Registration:**
  - Solo and clan registration, eligibility (including a verified Game ID when the rules require it), capacity, waiting list and promotion job, withdrawal, check-in configuration.
  - Clan rosters and substitutes, roster lock and snapshots (D §1 draw), transfer restriction (O-9).
- **Draw:** seeding (manual, random, later by rating), groups, fixture generation for single elimination, round robin and groups then knockout.
- **Standings and brackets:** they read through `results.officialResultsFor(stage)`, an interface that returns nothing until Phase 6.
- **Game ID verification workflow** (it uses 3A storage).
- **Clan logo review** (O-50).
- **Clan disband.**
- **Arabic search normalization of user content** for players, clans and competitions (the UI is English; names may be Arabic).

**Depends on:** 3A, 3B, O-5, O-9, O-12 to O-16.

**Database:**

- `organizer_applications`, `organizers`
- `competitions`, `competition_rule_versions`, `stages`, `stage_groups`
- `entries`, `entry_rosters`, `roster_snapshots`
- `fixtures`, `matches` (created in the `scheduled` state)
- `game_id_verifications`
- `clans.disbanded_at`

**API:**

- `/organizer-applications`
- `/competitions` (CRUD and transitions)
- `/competitions/:slug/entries`, `/rosters`, `/draw`, `/fixtures`, `/standings`
- `/me/game-id-verification`
- The admin queues

**UI:** F §1 competition pages, F §4 organizer workspace, the clan competition roster page, the admin queues.

**Security:**

- Organizer and staff scope policies.
- Staff cannot also be entrants.
- Rule changes audited.

**Tests:**

- Every lifecycle transition, valid and invalid.
- Concurrent registrations at capacity: no overbooking.
- Duplicate registration.
- Ineligible roster (S23).
- A player on two rosters is blocked.
- A deterministic draw with a fixed seed.
- Fixture generation for each format, including odd counts and byes.
- Snapshots stay unchanged after a clan changes.

**Acceptance:** an organizer can run a competition up to `scheduled` with generated fixtures. Nothing can be played yet, and the UI says so; there are no dead buttons.

**Risks:**

- Bracket edge cases (byes, withdrawals).
- Rules JSON drifting from its schema. It is validated by a versioned Zod schema.

## Phase 5 — Real-time messaging core (L)

**Scope:**

- WebSocket gateway: authentication, periodic re-check, the Redis adapter, limits, backpressure.
- Channel model and `ChannelPolicy`.
- Clan chat and announcements.
- Competition chat and announcement channels.
- Live notification delivery.
- Production email through the chosen provider: SPF, DKIM, the sending domain (O-33).
- Notification preferences and quiet hours.
- The reconnect and missed-message protocol.

**Depends on:** 3A (notifications, Redis), O-33.

**Database:** `channels`, `channel_members`, `messages`, `message_reactions`, `read_cursors`, `user_blocks`.

**API and WebSocket:** `/ws`, plus `/channels/:id/messages` (cursor history).

**UI:** `/chat` with clan and competition channels, the notification bell in real time, connection-status banners.

**Security:**

- Authorization on join and on every send.
- Revoke on membership change (S14).
- Rate limits.
- Client message IDs.

**Tests:**

- WebSocket integration on real Redis across 2 API instances.
- A kicked member is disconnected (S14).
- Reconnect recovers exactly the missed messages, with no duplicates.
- Load: 1,500 sockets and chat at 20 messages a second on staging, with the p95 delivery figure reported.

**Acceptance:** NFR-3 chat delivery is met at the year-1 load on staging.

**Risks:** proxy or host limits on WebSockets. Checked on staging early in the phase.

## Phase 6 — Match Rooms, results, evidence, disputes (XL)

**This is the integrity core. AC-1 to AC-28 are required here, except the appeal-related items, which close in Phase 7.**

**Scope:**

- **Match Room** (F §2): check-in, schedule proposals, host and room code (encrypted, never logged), match chat (append-only), next-action panel, timeline, help, technical and no-show cases.
- **Clan encounters:** hidden lineups with reveal, slot pairing, a room per game, parent encounter status, the knockout decider (O-12).
- **Submissions:** normalization, the derived winner, open and blind modes (O-25), duplicate-safe.
- **Confirmation and rejection.**
- **Evidence:** quarantine → clean → private, hash, revisions, no overwrite. Mandatory evidence by rule (O-24).
- **Finalization:** locks, the one-live-official-result constraint, the job set (advance, standings, notify; ratings come in Phase 8).
- **Disputes:** automatic opening in one transaction (AC-10), dispute chat, auto-assignment with the conflict-of-interest rule, evidence requests, escalation, decisions with reasons and rule references, step-up, `expectedVersion`.
- **Deadline jobs:** reminders, confirmation escalation, dispute escalation.
- **Workspaces:** the organizer match monitor and dispute queue, and the officials' case pages.
- **The public match page.**

**Depends on:** 4, 5, 3A. Decisions O-18 to O-28.

**Database:**

- `match_games`, `check_ins`, `schedule_proposals`, `room_codes`, `lineups`
- `result_submissions`, `result_confirmations`, `official_results`
- `evidence`
- `disputes`, `dispute_events`, `dispute_decisions`, `conflict_links`
- App-role privileges on the evidence and official-result tables limited to insert and select (revoked update and delete).

**API:**

- `/matches/:id` with `/check-in`, `/schedule-proposals`, `/room-code`, `/games/:n/submissions`, `/confirm`, `/reject`, `/evidence`
- `/disputes/:no` with `/assign`, `/evidence-requests`, `/decision`
- Official and organizer queues

**UI:** the Match Room, the game rooms, the dispute case for parties and for officials, organizer monitoring, the dashboard task list.

**Security:**

- Every action through the match or dispute policy inside the transaction.
- Spectator payloads stripped of private fields.
- Idempotency keys.
- Payload tests for room codes (S24).

**Tests:**

- **S1–S12, S15, S16, S19, S20, S22 and S24** as named tests.
- AC-1 to AC-12 and AC-14 to AC-25, AC-28.
- Concurrency: 2 confirmations arriving together, 2 official decisions arriving together.
- End-to-end: a full 1v1 match on two browser sessions, desktop and mobile, with an Arabic display name on one side.
- End-to-end: a dispute from contradiction to decision.

**Acceptance:** a 16-player single-elimination competition and an 8-clan group stage run from draw to final on staging, played by test users, with no manual database edits. The reconciliation job reports zero differences.

**Risks:**

- The biggest phase. It may split into 6a (1v1 rooms and results) and 6b (clan encounters and disputes) without changing the order.
- Staff availability for disputes during testing.

## Phase 7 — Appeals, corrections, statistics, pilot readiness (L)

**Scope:**

- **Appeals** (D §7), with the reviewer always different from the original decider.
- **Corrections:** a superseded official result → the reconciliation jobs (standings, bracket with a staff decision where a later match already started, statistics, prize hold).
- **Player and clan history and records** (W-D-L, win %) from official results only.
- **Membership history on profiles.**
- **The nightly reconciliation report.**
- **Pilot runbooks:** tournament day, dispute backlog, failed jobs, incident.
- **Production deployment** for an invite-only pilot. It needs the owner's authorization and O-48 (at least terms, privacy and rules).

**Database:** `appeals`, plus stats views or tables.

**Tests:**

- S13 end to end, including a correction after the next round has started.
- AC-26 and AC-27.
- Recompute is idempotent.
- A backup restore drill on staging.

**Acceptance:** pilot go or no-go checklist met. That means S1–S16, S19, S20, S22–S24 green, a restore drill done, runbooks written, and staff named (R2).

## Pilot milestone

**What it is:** real competitions with a limited, invited audience. EFSC clans are an obvious fit.

**What it measures:** the Part B success measures.

**What it shapes:** findings feed Phases 8–10 before the public launch.

## Phase 8 — Ratings, rankings, seasons, achievements (L)

**Scope:**

- Glicko-2 as approved (O-39): the ledger, daily periods, provisional status, the cautious ranking, anti-farming, collusion flags into review, reversal on correction.
- Ladders: global, country, season.
- Season soft reset.
- Achievements and trophies, with rules defined by the owner.
- Reputation, by the approved definition (O-10).

**Database:** `rating_periods`, `rating_ledger`, `ratings`, `seasons`, `season_standings`, `achievements`, `user_achievements`.

**Tests:**

- Known Glicko-2 reference vectors.
- A duplicate rating job has one effect (S10).
- S21.
- A correction reverses and recomputes.
- Forfeits not rated.

**Risks:** players reading ratings as final while they are provisional. The UI labels them.

## Phase 9 — Live streaming and the Broadcast Center (XL, its own domain)

**Scope, Stage 1:**

- Owner broadcast management and delegation grants.
- Broadcast sessions (D §8).
- The YouTube provider adapter: lifecycle status and viewer counts, with null shown as nothing.
- The Broadcast Center: `/watch`, featured items, schedule, replay links.
- Spectator chat.
- The control room: status, preview, manual provisional score, chat moderation, emergency stop, activity log.
- OBS overlay pages with scoped, revocable tokens.
- Delay settings and display.
- Homepage features.

**Stage 2** (a separate approval after KONAMI's written answer, O-34): a managed provider adapter (Cloudflare Stream, Mux or IVS) behind the same port, with webhooks, LL-HLS, and on-platform replays.

**Depends on:** 5, 6, the owner role, O-34 to O-38, and the platform's YouTube channel and API credentials.

**Database:** `broadcast_sessions`, `broadcast_assignments`, `overlay_tokens`, `broadcast_events`.

**Security:**

- No stream keys stored in Stage 1.
- Overlay tokens hashed and revocable.
- Provider credentials kept server-side.
- Overlay payloads tested for private fields.

**Tests:**

- S17, S18, S24 (overlays).
- A provider adapter against a recorded fake provider in tests only, never shown as live.
- Interruption leaves the match untouched.

**Risks:**

- KONAMI's terms.
- YouTube API quota.
- Equipment and operator staffing (O-38).

## Phase 10 — Community, global chat and DMs, content, prizes (L)

**Scope:**

- Global chat with moderation tools, reports, slow mode, language channels.
- DMs with message requests and age and safety defaults (O-32).
- Reports queue.
- Follow and feed (facts only).
- Featured players and clans.
- Editorial CMS (O-43).
- Prize records (O-41).
- Global announcements.
- Organizer analytics.

**Depends on:** 5, 8, the named moderator team (O-31), policies (O-30, O-48).

**Tests:**

- Spam and rate limits.
- Block and report flows.
- DM privacy defaults.
- Chat load at 2× the year-1 figures.
- Prize hold during a dispute.

## Phase 11 — Public launch hardening (M)

**Scope:**

- Load tests at 2× the year-1 figures for every critical path.
- The full runbook set.
- A security review: dependency audit, a permission matrix test sweep, an external penetration test if the budget allows.
- Legal pages from the owner.
- Account deletion and data export.
- Lighthouse budgets.
- An incident drill.
- The production promotion process.

**Acceptance:**

- Every S1–S24 test is green.
- NFR-3 to NFR-6 measured and reported.
- The owner signs the launch checklist.

---

## Integrity scenarios by phase

| Phase | Scenarios                                     |
| ----- | --------------------------------------------- |
| 3A    | S10 and S24 (frameworks)                      |
| 4     | S23                                           |
| 5     | S14                                           |
| 6     | S1–S9, S11, S12, S15, S16, S19, S20, S22, S24 |
| 7     | S13                                           |
| 8     | S21                                           |
| 9     | S17, S18, S24 (overlays)                      |

## What blocks Phase 3A today

1. Approval of this roadmap.
2. O-45 (pg-boss).
3. O-46 (hosting).
4. O-40 (MFA scope).
5. O-47 can wait until the scan-and-promote job lands, later in 3A.

**Phase 3B is blocked only by the design approval (B1).**

---

## A. Owner actions to start now (free, no code)

1. **Spectate test (O-106).** One evening, three devices: can an organizer spectate a 1v1 Custom Tournament match on mobile, and can it be screen-captured? The answer shapes integrity (REC-037) and broadcasting (REC-070).
2. **Write to KONAMI (O-34).** Ask for written guidance on tournaments, broadcasting, own infrastructure and sponsors.
3. **Brand clearance (O-52).** Trademark, domain and handle checks for Onside, Kopa and Rondo.
4. **eFootball facts (O-18).**
   - The Friend Match room flow.
   - What the result screen shows.
   - Whether there is an editable profile text field for the Game ID challenge code.
5. **Name staff (O-54, O-31):** 3–5 dispute officials and the first moderators.
6. **EFSC rule template (REC-020):** the standard ruleset as text.

## B. What the review would add to each phase (if approved)

| Phase | Additions                                                                                                                                                                                                                                                                                  | RECs                                                     |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| 3A    | API `/api/v1`; hash-chained audit log; English-only step 1; English email templates                                                                                                                                                                                                        | REC-090, 058, 002, 006                                   |
| 3B    | State components; English-only step 2; bidi and fallback font; low-end Android budget; Match Room, dispute and official screens designed                                                                                                                                                   | REC-100, 101, 003, 039                                   |
| 4     | Rule templates; settings checklist; disconnection rules; organizer tiers; game version; Game ID challenge and lock; badges; free agents; logo review; look-alike and profanity filter; Postgres search                                                                                     | REC-020–022, 026, 030, 010, 011, 015, 013, 017, 018, 091 |
| 5     | **Web push and PWA** (moved earlier); quick replies                                                                                                                                                                                                                                        | REC-034, 060                                             |
| 6     | Next-action bar; structured room details; availability scheduling; calendar; structured issues; spectated official matches; offline-safe submission; evidence standard; reused-image detection; dispute abuse and anti-delay rules; penalty scale; recruitment tryouts; cache revalidation | REC-031–033, 035–037, 040, 050, 051, 054–056, 014, 092   |
| 7     | Platform appeal; two-person rule; share cards; tournament-day mode; help centre; risk signals for review                                                                                                                                                                                   | REC-052, 053, 038, 084, 085, 012                         |
| Pilot | Platform-run weekly open cups                                                                                                                                                                                                                                                              | REC-082                                                  |
| 8     | Tiers; seasons on the game calendar; blueprints; series; dead-rubber flags                                                                                                                                                                                                                 | REC-080, 081, 023, 024, 057                              |
| 9     | Spectator-device capture; remote commentary; graphics pack                                                                                                                                                                                                                                 | REC-070–072                                              |
| 10    | Multi-language chat filter; scrims; highlights; broadcast analytics; sponsor inventory; optional Telegram bot                                                                                                                                                                              | REC-063, 083, 073, 074, 087, 061                         |
| 11    | Passkeys; S25–S30 in the final sweep                                                                                                                                                                                                                                                       | REC-016                                                  |

**Effect on effort:**

- Phase 4 grows from XL to XL+.
- Phase 6 likely splits into 6a and 6b (TR-16).
- The rest is absorbed inside the existing phases.

## C. After launch (P3, expansion)

- Double elimination, Swiss and GSL formats (REC-027).
- 2v2 and co-op competitions (REC-025, model ready).
- Stage C broadcasting with a managed provider (after O-34).
- Flutter app on the same API (bearer transport, O-29).
- International regional tables and federation partnerships.
- Monetization options (O-109): organizer pro tools, sponsored leagues, cosmetics. Never entry fees, betting or wallets.
