# Implementation tracker

**Read this first in any new session.** It is the single place that says where the project stands. Update it at every meaningful milestone.

- **Last updated:** 19 Dec 2026, by Claude.
- **Stage:** **Phase 02 complete on `main`.** P02-01 to P02-05 merged at `1c6cd8c` (PR #2, O-124); **P02-06 merged at `a9a80f2` (PR #4, 17 Dec 2026, owner's conditional approval, every condition checked first).** CI passed on `main` (`check` and `docker-dev-env`, e2e 83/83). Not deployed.
  - **Game ID privacy merged at `c9e71e7` (PR #5, 18 Dec 2026, owner's conditional approval, every condition checked first).** Public profiles and rosters show the verification status only. See `integration/game-id-privacy.md`.
  - **Phase 03 decisions approved 18 Dec 2026:** O-16 B, O-13 C (player-only score authority), O-9 B, and the plan's section 13 (pilot caps, roster lock, ranking and sporting playoffs). The **Phase 03 plan** (`roadmap/phase-03-plan.md`) is approved in direction with the owner's corrections. **Only P03-01 (the pure competition-engine package) is authorized**; every implementation PR needs the owner's approval before merging, and P03-02 needs its own authorization.
  - **Phase 03 plan `7f96853` (PR #6), P03-01 `bec1c42` (PR #7), P03-02 `250325b` (PR #8), P03-03 `b592b76` (PR #9, with the notice-delivery, step-up and last-referee fixes), P03-04 `7bd7a61` (PR #10, with the check-in fairness and late-registration notice fixes), P03-05 `5222b9d` (PR #11, with the roster-deadline and reservation-release fixes), P03-06 `ea83ce7` (PR #12, with the format, pending-registration and redraw-independence fixes), P03-07 `ae02a19` (PR #13, with the bye-redraw, shared-rank and playoff-completion fixes; merged 19 Dec 2026 on the owner's approval in chat; main CI success, tree identical to `cc4b21c`) merged.** **P03-08** (the competition web experience) is on `feat/p03-08-competition-web`, draft PR #14 against `main`, **not merged**. Phase 04 is not started.
  - O-1 approved on 17 Dec 2026: Direction D v2 with the owner's corrections, applied on `design/exploration` (`design/d2`, not merged).
  - Draft PR #3 (an earlier tracker update) is left untouched; this branch supersedes its content.
- **Owner decisions approved on 16 Dec 2026:** O-4 (sequence), O-45 (pg-boss, after the transactional test passed), O-111 with O-40 and O-11 (governance Model A, MFA, owner role), O-8 (roles added progressively), and all 13 Phase 01 tasks.

## 1. Where things are

| Item                  | Value                                                                                                                                                                                                                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production branch     | `main` at **`b592b76`**: P03-03 merged on 18 Dec 2026 (PR #9). P03-02 `250325b` (PR #8), P03-01 `bec1c42` (PR #7), Phase 03 plan `7f96853` (PR #6), Game ID privacy `c9e71e7` (PR #5), P02-06 `a9a80f2` (PR #4), P02-01 to P02-05 `1c6cd8c` (PR #2), Phase 01 `c755122` (PR #1). Not deployed. |
| Implementation branch | `feat/p03-08-competition-web`, from `main` after P03-07: P03-08. Draft PR #14, not merged.                                                                                                                                                                                                     |
| Design branch         | `design/exploration`: directions A to D, D v2 and its corrections. Never merged.                                                                                                                                                                                                               |
| Documentation branch  | None open. `docs/phase-03-plan` merged as PR #6.                                                                                                                                                                                                                                               |
| Deployed              | Nothing. No paid service is active.                                                                                                                                                                                                                                                            |

## 2. Verified results

**P03-08, 19 Dec 2026, on `feat/p03-08-competition-web` (local: built API and web app, real Postgres 16 + Redis, Chrome):** format, typecheck, drizzle check pass; API 411 / 411 (35 files; 2 new in `participation.int`); web unit 15 / 15; e2e: the full suite on both projects, on `cb2bcc5`, 94 passed, 10 skipped, 0 failed (12.4 min; the competition journeys run on the desktop project, the mobile project covers the 390 layouts and discovery). A first run had 1 failure (the draw clicked before the page refreshed after publishing the seeds; the draw form now appears only once the seeds are published). GitHub CI on `cb2bcc5`: success. Screens: discovery, competition page with "You in this competition", bracket, standings and playoffs, fixtures, entrants, rules and draw publication, clan entry, wizard, organizer dashboard, decision queues. API additions: `GET competitions/:slug/participation`, `POST competitions/preview`, public `ruleHistory`, clan crest in entries. Details: `docs/integration/p03-08.md`.

- **Owner review fixes, 19 Dec 2026:** a locked group's table now follows the final rank (the API lists rows by table position, so a playoff winner with the highest entry ID showed last: 2, 2, 2, 1); regression `standings.spec.ts` renders the table and expects 1, 2=, 2=, 2=. The discovery screenshot is taken on discovery, before the login redirect. The clan journey's clan names are built from fresh tags so a CI retry can't hit `uq_clans_name` (seen once after a transient proxy ECONNRESET). Local: API 411 / 411, web unit 18 / 18, e2e full suite 94 passed, 10 skipped, 0 failed.
- **Backlog (not blockers):** the public standings API could list a locked group by final rank too; a competitions module on the home page and dashboard; competition cover art upload; an admin list of pending capacity reviews; pause and resume in the dashboard; real-device checks (Android, iPhone safe area, low-end fonts).

**P03-07, 18 Dec 2026, on `feat/p03-07-advancement` (local, real Postgres 16 + Redis, pg-boss):** format, typecheck, drizzle check pass; API 409 / 409 (34 files; 12 in `advancement.int` and the 13-entry redraw with byes in `draws.int`: byes retire with an approved redraw, shared ranks inside playoff placings (four-way and five-way knockout fallback), playoff stages stay open until the procedure resolves). Migration `0020_advancement` (fixture results with revisions, advancement ledger, standing groups, standings cache, playoffs; `final` and `void` fixtures). Internal `ResultsService` (finalize, correct, void) and the `competitions.advance` job; public `GET competitions/:slug/standings`. Details: `docs/integration/p03-07.md`.

- **Backlog (not blockers):** the competition's own `in_progress → completed` transition (stages already complete themselves); knockout result corrections reconciled against the ledger (refused in P03); a sweep that re-enqueues advance jobs for results without a ledger row (lost-job safety net).

**P03-06, 18 Dec 2026, on `feat/p03-06-draws` (local, real Postgres 16 + Redis):** format, typecheck, drizzle check pass; API 396 / 396 (33 files; 14 in `draws.int`: the format checked against the confirmed entries before anything is written, seeding and the check-in close waiting for pending registrations (both paths drawn afterwards), redraw decisions independent of the requester, organizer and staff, manual seeds with a reason and publication, the 13-entry knockout (3 byes, 12 played), the five-entry league, groups → knockout crossover, a refused same-group crossover, concurrent and retried draw requests, ineligible entries, redraws with the limit and retired fixtures, invalid clan rosters). Migration `0019_draws` (stages, draws, fixtures, redraw requests, `entries.seed`; draws insert-only, fixtures never deleted or re-paired, retired fixtures stay retired). Redraws follow the exception policy through `redraw_requests` (requested with a reason by competition staff, decided by another person with `rule_exception.decide` and step-up); the plan's `draws.exception_id` is `redraw_request_id`.

**P03-05, 18 Dec 2026, on `feat/p03-05-clan-competitions` (local, real Postgres 16 + Redis):** format, typecheck, drizzle check pass; API 382 / 382 (32 files; 17 in `clan-entries.int`: the published roster deadline (both lock modes, O-9 from the published time), release of pre-lock rosters on withdrawal or rejection, registration and O-122, duplicate registrations, concurrent roster edits and competing claims on one player, the lock with removals, snapshot (O-6) and incomplete rosters, late additions, staff withdrawal, a departure racing the lock, the TGU §8.4 scenario, documented kicks, captain check-in and revocation, staff conflicts both ways). Migration `0018_clan_rosters` (roster rows, departures, captains, clan snapshots; triggers keep them append-only and the snapshot immutable).

**P03-04, 18 Dec 2026, on `feat/p03-04-individual-registration` (local, real Postgres 16 + Redis):** format, typecheck, drizzle check pass; API 365 / 365 (31 files; 17 in `entries.int`, including the check-in fairness and late-registration regressions). The 20-player race for the last place passed 3 of 3 repeated runs. GitHub CI on the PR head runs e2e.

- **Built:** migration `0016` (entries; one active entry per player and per clan; waiting-list sequence never reused; a trigger keeps `confirmed_count` exact so the capacity CHECK refuses overbooking); registration inside the window and state only; O-122 and profile gates; staff and entrant conflicts both ways; automatic or manual approval (critical rule `registration`), rejection with a reason, withdrawal; first-come waiting list with automatic promotion and an eligibility re-check (ineligible entries leave the list with the reason); close registration; competition check-in (critical rule `entryCheckIn` with a published window): a missing check-in withdraws the entry before any fixture exists and frees the place for a checked-in waiting player, but only for entries that actually had a check-in opportunity (an expired window cannot be opened; a new future window can be published; staff record attendance, with a reason, for an entry that never had the chance); capacity never below confirmed entries, and while a smaller capacity is proposed new players wait; players with entries are among the rule-change notice recipients, and recipients are reconciled under the competition lock before a change applies (a late registration gets its notice first, never twice); audit rows for every step.
- **Backlog (not blockers):** check-in reminders by email; staff disqualification of an entry (🔐 R) lands with the competition penalties; automatic registration closing at the published time.

**P03-03, 18 Dec 2026, on `feat/p03-03-rule-exceptions` (local, real Postgres 16 + Redis):** format, typecheck, drizzle check pass; API 348 / 348 (30 files; 12 in `rule-exceptions.int`, including the notice, step-up and referee regressions). GitHub CI on the PR head runs e2e.

- **Built:** `open-registration` (published → registration_open at the published time; freezes the critical rules; Official needs an independent referee); rule exception requests (proposed rules, changed critical fields, rounds and people affected, entrants at request, reason; one open at a time; other versions wait); decisions by reviewer, admin or owner (`rule_exception.decide`, matrix §4) with a reason, never by the requester, organizer or competition staff, serialized on the request row; Official workload changes need the owner and re-bind the capacity approval; approval creates one tracked notice per person; the change takes effect only when every notice is accepted by the mail provider or waived by a decider with a reason (retries with back-off, failure after the last try, resend and waive for recovery, hourly sweep); an Official workload change needs the owner with a fresh step-up; an active Official competition cannot lose its last independent referee (service and trigger); withdrawal; migrations `0014` (request columns, final-decision trigger, one-open index) and `0015` (notices, last-referee trigger).
- **Backlog (not blockers):** a roster-lock sweep at the published time (the scheduled lock is a manual action for now); clan roster editing screens in the web app; automatic opening at the published time (a sweep job) instead of the manual action; in-app and push notices arrive with P04.

**P03-02, 18 Dec 2026, on `feat/p03-02-competitions-foundation` (local, real Postgres 16 + Redis):** format, typecheck, drizzle check pass; API 336 / 336 (29 files; 20 in `competitions.int`, including the capacity-approval regressions), contracts 25 / 25, engine 98 / 98, web unit 15 / 15. GitHub CI on the PR head runs e2e.

- **Built:** migration `0012_competitions` (competitions, insert-only rule versions with a gap-free sequence and the frozen-critical-change trigger, rule exceptions, competition staff with the organizer-is-never-staff trigger, immutable identity columns, O-122 and lifecycle CHECKs); `competitions` module (create, update, new rule version, publish, cancel, staff appoint/revoke, owner capacity review); caps and the projected schedule through `@efp/competition-engine`; audit rows in the same transaction; permissions `competition.manage` (admin) and `competition.capacity.review` (owner only).
- **Follow-ups inside the plan (not blockers):** the entrant ↔ staff conflict check lands with entries (P03-04/05); the exception approval flow is P03-03 (the table and the database rule exist).

**P03-01, 18 Dec 2026, on `feat/p03-01-competition-engine` (local; GitHub CI on the PR head is the full check):** `@efp/competition-engine` 98 / 98 tests in 8 files; typecheck and build pass. Nothing else changed (the lockfile adds the new workspace package). Worked outputs in `integration/p03-01.md`.

**Game ID privacy, 18 Dec 2026, PR #5 (merged at `c9e71e7`). GitHub CI on the final head `d169797`: `check` and `docker-dev-env` passed; contracts 25/25, web unit 15/15, API 316/316, e2e 85 passed and 5 skipped. Local runs:**

| Check                                                                  | Result                                                                                        |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `format:check`, contracts build, `typecheck`, API build, drizzle check | pass (no schema change)                                                                       |
| Contracts unit                                                         | 25 / 25                                                                                       |
| Web unit                                                               | 15 / 15                                                                                       |
| API unit and integration (5 new in `game-id-privacy.int`)              | 316 / 316 (28 files)                                                                          |
| e2e, full suite (built API + built web, Chrome)                        | 85 passed, 5 skipped (the 5 phone-width-only tests, skipped by design in the desktop project) |

- **CI found a time bomb from P02-06 (already on `main`):** `time-zone.spec` wrote a fixed `last_seen_at` of 22:30 UTC on 17 Dec into the browser's own session. The server refreshes a session's `last_seen_at` on any request once 5 minutes have passed, so the test only held while that instant was in the future; the CI run at 22:37 UTC failed (2 of 85). Fixed in PR #5: the fixed instant now goes on a second session that is never used again, so nothing overwrites it. The assertions are unchanged. A rerun of `main`'s CI before this merge would also fail on it.
- The stronger e2e check (success, content type and page marker before the absence check) caught that the first RSC check read a 307 redirect; fixed. Mutation check: putting the ID back in the public projection fails the test.

**P02-06 before merge, 17 Dec 2026, from a clean checkout of `4d43643`:** format, typecheck, contracts 25/25, web unit 15/15, API 311/311, drizzle clean, API build, **e2e 83/83**. GitHub CI on `4d43643` and on `main` `a9a80f2`: `check` and `docker-dev-env` both passed, e2e 83/83. Details in `integration/p02-06.md` (pre-merge checks).

**P02-06, 17 Dec 2026, from a clean checkout of `477e38d` (CI steps run locally in order):**

| Check                                                                          | Result                                          |
| ------------------------------------------------------------------------------ | ----------------------------------------------- |
| `pnpm install --frozen-lockfile`, `format:check`, contracts build, `typecheck` | pass                                            |
| Contracts unit                                                                 | 25 / 25                                         |
| Web unit (7 new time-zone tests)                                               | 15 / 15                                         |
| API unit and integration (real Postgres 16 + Redis 7)                          | 311 / 311 (27 files)                            |
| Drizzle schema drift check                                                     | in sync (no schema change)                      |
| e2e (built API + built web, Chrome, mobile and desktop)                        | 66 / 66 (56 existing + 10 new in `design.spec`) |

- The first clean run had 2 failures, both the existing assertion "Happens on … UTC" in `recovery.spec`. This machine's clock is Europe/Istanbul, and times now follow the viewer's zone. The e2e browsers are now pinned to UTC unless a test sets its own zone. The assertion is unchanged, and the rerun passed 66/66.
- After that run, one style fix (Game ID lettering width) was checked with `design.spec` (10/10) and goes through GitHub CI on the PR head.
- Not verified: real phones (iPhone and Android installs, the virtual keyboard, low-end fonts) and Lighthouse.

**Phase 02, 16 Dec 2026, at `16015fc`:**

- Real Postgres 16 and Redis 7, Node 22, system Chrome.

| Check                                  | Phase 01 baseline | Now                            |
| -------------------------------------- | ----------------- | ------------------------------ |
| Contracts                              | 25                | 25 / 25                        |
| Web unit (new)                         | —                 | 8 / 8                          |
| API unit and integration               | 254               | 311 / 311 (27 files)           |
| End-to-end, desktop + mobile           | 42                | 56 / 56                        |
| **Total**                              | **321**           | **400 / 400**                  |
| Typecheck, format, `pnpm audit --prod` | pass              | pass, no known vulnerabilities |
| Migrations                             | 0000–0008         | 0000–0011, no drift            |

- **New tests:** MFA reset (17), Game ID (25), organizers (13), cache headers (2), migration backfill check, web copy (8), and e2e recovery, verification, organizers and PWA (7 journeys × 2 viewports).
- **No existing test was removed or weakened.**
- **Bugs the new tests found and that are fixed:**
  - Cancel and expiry restored the wrong verification status.
  - An organizer appeal attached to an outdated decision.
  - The first service-worker install reloaded the page.
  - A 201 with an empty body broke the web client.

**Acceptance review, 16 Dec 2026, at `e902fa2`:**

- Contracts 25/25, API 254/254 (23 files), end-to-end 42/42, for a total of **321/321**.
- Typecheck and format pass. `pnpm audit --prod` is clean.
- Migrations 0000–0008 show no drift.

**What the review fixed:**

1. A non-production `NODE_ENV` is refused on public URLs, so development defaults can't run in production.
2. The daily audit anchor is now recorded (`audit_anchors`), retried every hour and caught up after an outage. It is monitored through `GET /admin/system-health` and the admin card, and the server warns at start-up when the anchor is older than 26 hours.
3. The cross-spawn advisory is fixed with an override.

Full report: `integration/phase-01.md`.

**Earlier result, at `698d77f`:**

Real Postgres 16 and Redis 7, Node 22.23, system Chrome for end-to-end.

| Check                        | Baseline (Phase 2) | Now                         |
| ---------------------------- | ------------------ | --------------------------- |
| Formatting, typecheck, lint  | pass               | pass                        |
| Contract tests               | 25                 | 25 / 25                     |
| API unit and integration     | 119                | 241 / 241 (22 files)        |
| End-to-end, desktop + mobile | 24                 | 40 / 40                     |
| **Total**                    | **168**            | **306 / 306**               |
| Schema drift                 | none               | none (migrations 0000–0007) |
| API build, web build         | pass               | pass                        |

Changed tests: the 24 original end-to-end tests now use the English labels; their assertions are unchanged, except the language test, which now checks English LTR (as O-101 requires). Staff fixtures turn on MFA, as the new rule requires.

Not verified here: the CI `docker-dev-env` job (no Docker in this workspace), Lighthouse, real phones, a real SMTP provider.

## 2b. Phase 02 task status

| Task                                           | Status                                                                                                                              | Commit                 |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| P02-01 MFA recovery (O-120)                    | done                                                                                                                                | `06a3fc4`              |
| P02-02 English-only stage 2                    | done                                                                                                                                | `8001d32`              |
| P02-03 PWA foundation                          | done                                                                                                                                | `16015fc`              |
| P02-04 Game ID verification (O-5, O-18, O-122) | done. The live in-game challenge is built but **off** (`GAME_ID_LIVE_CHALLENGE_ENABLED=false`) until O-18 is confirmed in the game. | `06a3fc4`              |
| P02-05 Organizer tiers (O-114, O-115)          | done. The platform-experience path is blocked until competitions exist (P03).                                                       | `d7fa742`, `4243094`   |
| P02-06 Design rollout (O-1)                    | done, **merged** (PR #4, `a9a80f2`). See `integration/p02-06.md`.                                                                   | `4a4b1d3` to `4d43643` |

## 3. Phase 01 task status

| Task   | Status | Commit               | Tests added (all passing)                                                                                                                               |
| ------ | ------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P01-01 | done   | `31dbf2d`            | —                                                                                                                                                       |
| P01-02 | done   | `d17c5fc`            | redact unit tests; `logging.int` (request id, S24 secrets not logged)                                                                                   |
| P01-03 | done   | `a091e01`            | `jobs.int`: commit, rollback, visibility, secrets, concurrency, duplicates, retry, dead letter, crash, lost connection, offline database, graceful stop |
| P01-04 | done   | `e30824d`            | `email-outbox.int`: queued not inline, no tokens stored, rollback, SMTP down, duplicate delivery, retry leaves one link, English only                   |
| P01-05 | done   | `ab84e33`            | `audit.int` (chain, concurrency, append-only, tamper detection, anchor, least-privilege role); `migrations.int` (existing data)                         |
| P01-06 | done   | `731a84f`            | `roles.int`                                                                                                                                             |
| P01-07 | done   | `fa232e7`, `ae66473` | `mfa.int` (21 tests), mfa-crypto unit tests, `staff-guard.int`                                                                                          |
| P01-08 | done   | `ae66473`            | `staff-guard.int` step-up                                                                                                                               |
| P01-09 | done   | `195959f`            | `governance.int` (14 tests)                                                                                                                             |
| P01-10 | done   | `e0e50e7`            | `owner-recovery.int` (13 tests); CLI smoke test on a scratch database                                                                                   |
| P01-11 | done   | `84f4566`            | `sessions.int`; staff new-device notice in `mfa.int`                                                                                                    |
| P01-12 | done   | `d627091`            | `user-content.int`; e2e `user-content.spec`, redirects                                                                                                  |
| P01-13 | done   | `698d77f`            | e2e `security.spec` (5 journeys × 2 viewports)                                                                                                          |

## 4. Known limitations

- **Hash chain trust:** a database superuser can rewrite the whole chain. Only the emailed daily anchor detects it, and only if the owner keeps the emails outside the database. The anchor is now scheduled and monitored; `audit:verify` is still run by hand. (`operations/audit-log.md`)
- **Email is at least once:** a crash between the provider accepting a message and the delivery record can send it twice (the Message-ID lets receivers drop it).
- **Search does not normalise Arabic** (alef forms, diacritics, ta marbuta): `أحمد` does not find `احمد`. Planned with multilingual search in P03.
- **Names reject all Unicode format characters** (to stop direction spoofing). This also rejects the zero-width joiner and non-joiner, so some emoji sequences and Persian spellings cannot be used in names.
- **No admin tool to reset another user's MFA.** A staff member who loses their phone and codes can still be **removed** at once: revoking a role needs nothing from them. They can't be **restored** except by a database script. The owner's own case is covered by `owner:recover`. Proposed fix: P02-01.
- **Staff sign-in alerts compare browser and system only**, not location.
- **Step-up and MFA are not offered to the future Flutter app** (bearer tokens, O-29) yet.

- **Phase 02 limitations** (full list: `integration/phase-02.md`):
  - Revocation is per Game ID, not per person; banning a person is the sanctions system (Phase 06/07).
  - A Game ID taken by a squatter can be re-verified or revoked after a conflict claim, but nothing releases it to the claimant (O-123).
  - Account sharing can't be detected.
  - Evidence recordings are links, not uploads.
  - Times follow the viewer's zone (P02-06); the first page of a first visit renders in UTC, labelled, then refreshes once.
  - Eligibility (O-122) is enforced where it applies today (Verified and Official organizers). Competitions, rosters and rankings call `GameIdentityService.assertEligible` from Phase 03.
  - Web Push is Phase 04.
- **MFA reset:** if one attacker controls both the password and the email inbox, the defences are the reviewer, the owner's notice and the 24-hour window.

## 5. Technical debt

- The web typecheck includes `.next/types`, so a stale local `.next` folder can break it (`rm -rf apps/web/.next`).
- pg-boss runs inside the API process; a separate worker process is a deployment option later (same code).
- The e2e suite creates one owner per run and shares it between tests.

## 6. Outstanding decisions

- **Decided 18 Dec 2026:** O-16 B, O-13 C with the narrower result permission, O-9 B (full text in the decision register); PR #5 merge (Game ID privacy).
- **Decided 17 Dec 2026:** O-124 (merged separately), O-1 (Direction D v2 with corrections), Game ID privacy policy.
- **Owner proposals pending approval:** O-123, O-125, O-126, O-127, O-128 (text in the decision register). Not implemented.
- **Still open:** O-18 (in-game facts; the live challenge stays off), O-106 (spectator-source test), O-31 (named moderators).
- **Decided 18 Dec 2026 (plan §13):** pilot caps, roster lock policy, ranking restart rule and sporting playoffs. Nothing blocks P03-01.
- **Pending for later phases, not assumed:** O-12 (decider participants, P06), O-21, O-23 to O-28 (P05).

## 7. Next recommended action

1. The owner reviews the P03-08 draft PR #14. No merge and no Phase 04 without the owner's approval.

### Phase 03 completion assessment (19 Dec 2026)

| Package                                                    | State                          |
| ---------------------------------------------------------- | ------------------------------ |
| P03-01 competition engine                                  | Merged (`bec1c42`)             |
| P03-02 competitions, rule versions, staff, capacity review | Merged (`250325b`)             |
| P03-03 open registration, rule exceptions, notices         | Merged (`b592b76`)             |
| P03-04 individual registration, waiting list, check-in     | Merged (`7bd7a61`)             |
| P03-05 clan entries, rosters, captains, departures         | Merged (`5222b9d`)             |
| P03-06 seeding, draws, fixtures, redraws                   | Merged (`ea83ce7`)             |
| P03-07 results, advancement, standings, playoffs           | Merged (`ae02a19`)             |
| P03-08 competition web experience                          | Done; draft PR #14, not merged |

Genuinely unfinished after Phase 03: no result can enter the system until P05 (result reporting and confirmation; P03 only has the internal interface), so a real competition stops at the draw in production; the competition's own `in_progress → completed` transition and archive; knockout result corrections (P07); sweeps for registration opening and closing, the scheduled roster lock and check-in reminders (all manual actions now); a re-enqueue sweep for results without a ledger row; disqualification and penalties; in-app and push notices (P04); real-device testing.

Readiness: Phase 03 is complete as a pre-results platform. Organizers can create, publish, register, check in, lock rosters, seed and draw; players and clans can register and follow brackets and standings. Live play needs P05's result reporting, so it is not ready for a real competition with results yet.

2. The owner decides the pending proposals (O-123, O-125 to O-128) and confirms O-18 and O-106. 3. Each later Phase 03 PR starts only with the owner's explicit approval, as in the plan §10.

## 8. How to run Phase 01 locally

See `docs/operations/owner-recovery.md` for bootstrap, `docs/operations/audit-log.md` for verification, and `docs/operations/database-migrations.md` before applying migrations anywhere shared.

```bash
docker compose up -d
pnpm install && pnpm --filter @efp/contracts build
pnpm --filter @efp/api db:migrate:dev
pnpm --filter @efp/api dev     # API and job workers on :4000
pnpm --filter @efp/web dev     # web on :3000
# Make yourself owner (register and verify the account first):
pnpm --filter @efp/api build && node apps/api/dist/cli/owner-bootstrap.js <username>
pnpm test                      # unit + integration (needs postgres + redis)
pnpm --filter @efp/web test:e2e
```
