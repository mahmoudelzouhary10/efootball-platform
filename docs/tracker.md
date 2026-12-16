# Implementation tracker

**Read this first in any new session.** It is the single place that says where the project stands. Update it at every meaningful milestone (end of a task, a failed test that blocks, a new decision, a phase report).

- **Last updated:** 16 Dec 2026, by Claude (Phase 01 in progress: API tasks and English-only done, web security screens next).
- **Stage:** Phase 01 approved by the owner (O-4, O-45, O-111 with O-40 and O-11, O-8 approved on 16 Dec). Implementation on `feat/phase-01-foundation`.
- **Interim results (16 Dec):** API 241/241 tests, e2e 30/30 (desktop and mobile). P01-01 to P01-12 committed; P01-13 (web screens) in progress.

## 1. Where things are

| Item                      | Value                                                                                                          |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Production branch         | `main` at `ccf3701` (Phases 1–2). Never committed to directly.                                                 |
| Documentation branch      | `docs/strategic-review` (this file). Docs only. Not merged.                                                    |
| Implementation branch     | `feat/phase-01-foundation` = `main` + the docs commits + Phase 01. Not merged, not deployed.                   |
| Design branches (history) | `design/concepts`, `design/matchnight`. Not merged. Their stale `.next` cache breaks local typecheck (see §5). |
| Deployed                  | Nothing. No paid service is active.                                                                            |

## 2. Verified baseline (16 Dec 2026, clean checkout of `main` at `ccf3701`)

Run on a fresh `git worktree`, local Postgres 16 and Redis 7, Node 22.23, pnpm 10.28. Actual results:

| Check                                   | Command                                           | Result                                                 |
| --------------------------------------- | ------------------------------------------------- | ------------------------------------------------------ |
| Install                                 | `pnpm install --frozen-lockfile`                  | OK                                                     |
| Formatting                              | `pnpm format:check`                               | OK                                                     |
| Contracts build                         | `pnpm --filter @efp/contracts build`              | OK                                                     |
| Type-check (`lint` is the same command) | `pnpm typecheck`                                  | OK, api and web                                        |
| Unit tests, contracts                   | `pnpm test`                                       | 25 / 25 passed                                         |
| Unit and integration tests, API         | `pnpm test` (real Postgres and Redis)             | 119 / 119 passed, 8 files                              |
| Schema drift                            | `drizzle-kit check` and `generate`                | No drift. Migrations `0000_init`, `0001_players_clans` |
| API build                               | `pnpm --filter @efp/api build`                    | OK, 59 files                                           |
| End-to-end, mobile and desktop          | `pnpm --filter @efp/web test:e2e` (system Chrome) | 24 / 24 passed in 1.5 min                              |
| **Total**                               |                                                   | **168 / 168 passed**                                   |

Not verified here: the CI `docker-dev-env` job (Docker is not available in this workspace; it was green in CI on `ccf3701`), Lighthouse, and real devices.

## 3. What exists and works (keep it)

Verified by the tests above, not by file names.

| Area     | What works                                                                                                                                                        |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts | Register, verify email, log in with the username, log out, forgot and reset password, Argon2 hashes, breached-password check (switchable)                         |
| Sessions | Server-side sessions in Postgres, HttpOnly cookie not readable from JavaScript, revocation                                                                        |
| Security | Origin check against CSRF, rate limiting in Redis, Helmet headers, strict Zod validation, problem+json errors with stable codes                                   |
| Access   | Platform roles `admin` and `moderator`, permission guard, bootstrap CLI `role:grant`, audit log of every sensitive action                                         |
| Players  | Profile with avatar, public page, Game ID stored and shown as **not verified**                                                                                    |
| Clans    | Application → admin review (approve, reject with reason) → founder leads; join requests, invitations, promote, transfer leadership, kick, leave; discovery search |
| Media    | Image upload, re-encode with sharp, stored on local disk                                                                                                          |
| Web      | 17 pages: auth flows, dashboard, profile, clans, clan management, admin queue. Phase 2 design system.                                                             |

API surface: 7 controllers, 42 endpoints (13 GET, 27 POST, 2 PATCH). Database: 12 tables.

## 4. Gaps against the approved plan (what Phase 01 fixes first)

| Gap                                                                                                                          | Kind                 | Fixed in |
| ---------------------------------------------------------------------------------------------------------------------------- | -------------------- | -------- |
| The interface is Arabic-first with RTL; `ar.json` and `en.json` (387 lines each); next-intl in 45 files                      | Conflicts with O-101 | P01, P02 |
| `CLAUDE.md` still says "Arabic RTL first"                                                                                    | Outdated rule        | P01      |
| No owner role, no MFA, no step-up, no cooling-off, no break-glass                                                            | Missing security     | P01      |
| The audit log can be updated or deleted at the database level; no hash chain                                                 | Security             | P01      |
| Emails are sent inside the request (`await mailer.send`); a slow SMTP server slows or fails the request, and nothing retries | Reliability debt     | P01      |
| No background job system                                                                                                     | Missing              | P01      |
| Nest's default logger; no structured logs, no redaction of secrets                                                           | Security             | P01      |
| Permissions `organizer_application.review` and `dispute_escalation.resolve` exist with no feature behind them                | Harmless debt        | P03, P05 |
| Media on local disk; no object storage or quarantine                                                                         | Missing              | P05      |
| No PWA, no push, no WebSockets                                                                                               | Missing              | P02, P04 |

Nothing found broken. The only failing commands were environmental (§5).

## 5. Known limitations and environment notes

- **Local typecheck fails in the main working copy** because `apps/web/.next` holds generated types from the design branches. Fix locally with `rm -rf apps/web/.next`. CI and a clean checkout are not affected.
- **`pnpm format:check` fails in the main working copy** only because of the untracked `apps/web/dshot.mjs` and `efootball-platform-project.md`. They are not committed, on purpose.
- **E2E with `CI=true` outside CI** fails all 24 tests because Playwright's Chromium is not installed; without `CI`, the tests use the system Chrome and pass.

## 6. Outstanding decisions

The full register is [`decisions/owner-decision-register-v2.md`](decisions/owner-decision-register-v2.md). Part 0 of that file sorts them into A (blocking), B (engineering judgment) and C (deferred).

**Blocking Phase 01 (category A):** O-4, O-45, O-111 (with O-40 and O-11), O-8.

## 7. Backlog status

The backlog is [`roadmap/backlog.md`](roadmap/backlog.md).

| Phase   | Status                         |
| ------- | ------------------------------ |
| P01     | Planned. Waiting for approval. |
| P02–P11 | Not started.                   |

Task status for P01 lives in the backlog table and is mirrored here when a task changes.

## 8. Commits

| Commit    | Branch                  | What                                       |
| --------- | ----------------------- | ------------------------------------------ |
| `ccf3701` | `main`                  | Last commit of Phase 2                     |
| `1670765` | `docs/strategic-review` | Strategic review and second planning round |
| (latest)  | `docs/strategic-review` | Tracker, backlog, decision checkpoint      |

## 9. Next recommended action

1. The owner approves or changes the four blocking decisions and the Phase 01 scope (backlog §3).
2. Then: create `feat/phase-01-foundation` from `main` and start with task P01-01.
3. In parallel, owner actions with no code: O-1 design feedback, the spectate test (O-106), the KONAMI letter (O-34).
