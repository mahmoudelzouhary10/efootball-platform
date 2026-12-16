# Implementation tracker

**Read this first in any new session.** It is the single place that says where the project stands. Update it at every meaningful milestone.

- **Last updated:** 16 Dec 2026, by Claude, after the Phase 01 acceptance review.
- **Stage:** **Phase 01 accepted by Claude's review and open for the owner's review as draft PR #1** (https://github.com/mahmoudelzouhary10/efootball-platform/pull/1). It is not merged or deployed. The Phase 02 scope is proposed in `roadmap/backlog.md` §3b; implementing it needs the owner's approval.
- **Owner decisions approved on 16 Dec 2026:** O-4 (sequence), O-45 (pg-boss, after the transactional test passed), O-111 with O-40 and O-11 (governance Model A, MFA, owner role), O-8 (roles added progressively), and all 13 Phase 01 tasks.

## 1. Where things are

| Item                  | Value                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Production branch     | `main` at **`c755122`**: Phase 01 merged on 16 Dec 2026 (PR #1, merge commit), after every owner condition was checked. Not deployed. |
| Implementation branch | `feat/phase-02-identity-organizers-pwa`, branched from `c755122`. Not merged, not deployed.                                           |
| Documentation branch  | `docs/strategic-review` (fully contained in the implementation branch)                                                                |
| Deployed              | Nothing. No paid service is active.                                                                                                   |

## 2. Verified results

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

## 5. Technical debt

- next-intl is still in 51 files: 47 `useTranslations`, 49 `getTranslations`, 19 `setRequestLocale`, 450 strings. It is removed in P02-02, separately from the design rollout.
- The web typecheck includes `.next/types`, so a stale local `.next` folder can break it (`rm -rf apps/web/.next`).
- pg-boss runs inside the API process; a separate worker process is a deployment option later (same code).
- The e2e suite creates one owner per run and shares it between tests.

## 6. Outstanding decisions

**Blocking Phase 02:**

- O-1: design v2.1 as the direction. Preview: branch `design/exploration`, kept separate from the app branch by the owner's rule.
- O-5 with O-18: the Game ID verification method, and confirming the in-game facts.
- O-114 and O-115: the Verified organizer criteria, and Official organizers.
- New, O-120: who may approve an MFA reset.
- New, O-122: whether a Verified Game ID is required for organizer-run competitions and official rosters.

Recommendations are in `roadmap/backlog.md` §3b. Before Phase 03: O-16, O-13, O-9. Full list: `decisions/owner-decision-register-v2.md`, Part 0.

## 7. Next recommended action

1. The owner reviews draft PR #1 and approves, or doesn't approve, the merge into `main`.
2. The owner approves the v2.1 design (O-1) and decides O-5, O-18, O-114, O-115, O-120 and O-122.
3. With approval, Phase 02 runs in this order: P02-01 → P02-02 → P02-03 → P02-04 → P02-05 → P02-06 (backlog §3b).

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
