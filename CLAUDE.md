# eFootball Competitive Platform — engineering rules

Read before changing code. Then read `docs/tracker.md` (where the project stands) and
`docs/README.md` (the index of every planning document). The approved architecture lives in
`docs/architecture.md`.

## Non-negotiables

- Business rules are enforced on the server and, where possible, by database constraints.
  The web app only reflects them. Never add a rule to the frontend alone.
- Every route is authenticated by default. Opt out only with `@Public()` and a reason.
- Platform permissions go through `@RequirePermissions(...)`; resource-scoped checks
  (clan leader, competition staff) go in a per-module policy, checked inside the transaction.
  Routes with platform permissions also require an MFA-verified session (enforced by the guard).
- Sensitive staff actions add `@RequireStepUp()` and take a written `reason`.
- Expected failures throw `AppError` with a stable `ErrorCode` from `@efp/contracts`.
  Never rename a shipped code.
- Request bodies are validated with strict Zod schemas from `@efp/contracts` via `ZodPipe`.
- Multi-row changes run in one `db.transaction`; audit-log writes take the same `tx`.
- Background work is a pg-boss job enqueued **inside the same transaction** as the change that
  causes it (`JobsService.enqueue(..., tx)`). Handlers must be idempotent: a job can run twice.
- Never put passwords, tokens, session IDs, MFA secrets, recovery codes, room codes or stream
  keys in job payloads, audit metadata or logs. The audit service and the logger reject or
  redact them; do not work around that.
- Time comes from the injected `Clock`, never `new Date()` in business code.
- No mock data, placeholder logic, or buttons that do nothing.
- A feature is done only when its integration tests (real Postgres + Redis) pass.

## Layout

- `apps/api` — NestJS modular monolith. One folder per module in `src/modules`; a module owns
  its tables and other modules call its service, never its tables.
- `apps/web` — Next.js (App Router). **English-only interface, left to right.** User content
  (display names, clan names, chat) may be in any language: render it with `dir="auto"` or
  `<bdi>` so mixed-direction text never breaks a layout.
- `packages/contracts` — Zod request schemas, response types, error codes shared by both.

## Database

- Schema: `apps/api/src/db/schema.ts`. After changing it: `pnpm --filter @efp/api db:generate`,
  review the SQL, and hand-edit for anything Drizzle can't express. CI fails on schema drift.
- Never edit a migration that has been merged. Never reset or drop a database that is not a
  `_test` database without the owner's explicit approval.
- `audit_logs` is append-only and hash-chained by a trigger. See `docs/operations/audit-log.md`.

## Progress tracking

Update `docs/tracker.md` after every meaningful milestone: task status, commits, real test
results, open issues. The next session, human or agent, starts there.

## Commands

```bash
docker compose up -d                       # postgres, redis, mailpit
pnpm install
pnpm --filter @efp/contracts --filter @efp/competition-engine build
pnpm --filter @efp/api db:migrate:dev
pnpm --filter @efp/api dev                 # API on :4000 (runs the job workers too)
pnpm --filter @efp/web dev                 # web on :3000
pnpm test                                  # all tests (needs postgres + redis)
```
