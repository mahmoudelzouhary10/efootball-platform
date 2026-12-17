# Implementation tracker

**Read this first in any new session.** It is the single place that says where the project stands. Update it at every meaningful milestone.

- **Last updated:** 17 Dec 2026, by Claude.
- **Stage:** **Phase 02 (P02-01 to P02-05) merged into `main` (`1c6cd8c`, PR #2, O-124).** CI passed on `main` at `1c6cd8c`.
  - **Phase 02 is not complete:** P02-06 (design rollout) waits for the owner's approval of Direction D (O-1).
  - Not deployed.
  - Design directions A, B, C and the refined Direction D (Competitive Arena) are on `design/exploration` (`design/d/`).
- **Owner decisions approved on 16 Dec 2026:** O-4 (sequence), O-45 (pg-boss, after the transactional test passed), O-111 with O-40 and O-11 (governance Model A, MFA, owner role), O-8 (roles added progressively), and all 13 Phase 01 tasks.

## 1. Where things are

| Item                  | Value                                                                                                                                                                                                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production branch     | `main` at **`1c6cd8c`**: Phase 02 P02-01 to P02-05 merged on 17 Dec 2026 (PR #2, merge commit; tree equal to the tested `9b17971`), after every O-124 condition was checked. CI on `main`: passed (`check`, `docker-dev-env`). Phase 01 was `c755122` (PR #1). Not deployed. |
| Implementation branch | `feat/phase-02-identity-organizers-pwa`: merged. P02-06 will start from `main` after O-1.                                                                                                                                                                                    |
| Documentation branch  | `docs/strategic-review` (fully contained in the implementation branch)                                                                                                                                                                                                       |
| Deployed              | Nothing. No paid service is active.                                                                                                                                                                                                                                          |

## 2. Verified results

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

| Task                                           | Status                                                                                                                              | Commit               |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| P02-01 MFA recovery (O-120)                    | done                                                                                                                                | `06a3fc4`            |
| P02-02 English-only stage 2                    | done                                                                                                                                | `8001d32`            |
| P02-03 PWA foundation                          | done                                                                                                                                | `16015fc`            |
| P02-04 Game ID verification (O-5, O-18, O-122) | done. The live in-game challenge is built but **off** (`GAME_ID_LIVE_CHALLENGE_ENABLED=false`) until O-18 is confirmed in the game. | `06a3fc4`            |
| P02-05 Organizer tiers (O-114, O-115)          | done. The platform-experience path is blocked until competitions exist (P03).                                                       | `d7fa742`, `4243094` |
| P02-06 Design rollout                          | **blocked by O-1.** Three directions are in `design/exploration`.                                                                   | —                    |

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
- **Dates use the `en` locale** (12-hour clock); O-103's en-GB 24-hour default is not applied yet.
- **No admin tool to reset another user's MFA.** A staff member who loses their phone and codes can still be **removed** at once: revoking a role needs nothing from them. They can't be **restored** except by a database script. The owner's own case is covered by `owner:recover`. Proposed fix: P02-01.
- **Staff sign-in alerts compare browser and system only**, not location.
- **Step-up and MFA are not offered to the future Flutter app** (bearer tokens, O-29) yet.

- **Phase 02 limitations** (full list: `integration/phase-02.md`):
  - Revocation is per Game ID, not per person; banning a person is the sanctions system (Phase 06/07).
  - A Game ID taken by a squatter can be re-verified or revoked after a conflict claim, but nothing releases it to the claimant (O-123).
  - Account sharing can't be detected.
  - Evidence recordings are links, not uploads.
  - Times show in UTC.
  - Eligibility (O-122) is enforced where it applies today (Verified and Official organizers). Competitions, rosters and rankings call `GameIdentityService.assertEligible` from Phase 03.
  - Web Push is Phase 04.
- **MFA reset:** if one attacker controls both the password and the email inbox, the defences are the reviewer, the owner's notice and the 24-hour window.

## 5. Technical debt

- The web typecheck includes `.next/types`, so a stale local `.next` folder can break it (`rm -rf apps/web/.next`).
- pg-boss runs inside the API process; a separate worker process is a deployment option later (same code).
- The e2e suite creates one owner per run and shares it between tests.

## 6. Outstanding decisions

- **O-1:** approve the refined Direction D — Competitive Arena (`design/d/`, 20 screens and a component library), or ask for changes. This blocks P02-06.
- **O-18:** confirm in the game what another player sees in User Details (team name, User ID) and the team-name length. Until then the live challenge stays off.
- **New, O-123:** how to release a Game ID from a profile that doesn't own it after an upheld conflict.
- **O-124:** decided 17 Dec 2026: P02-01 to P02-05 merged separately from P02-06.
- **Before Phase 03:** O-16, O-13, O-9.

## 7. Next recommended action

1. The owner reviews Direction D (O-1). With approval, P02-06 starts from `main`.
2. The owner confirms the in-game facts (O-18) and decides O-123.
3. Phase 03 starts only with the owner's explicit approval.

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
