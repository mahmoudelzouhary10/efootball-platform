# Phase 01 integration report: foundation and security

- **Branch:** `feat/phase-01-foundation` → `main`. **Do not merge without the owner's explicit approval. Do not deploy.**
- **Scope:** the 13 approved Phase 01 tasks (backlog §3), plus fixes from the acceptance review.
- **Contains:** the planning documents from `docs/strategic-review` too (docs only).

## 1. Change summary

| Area       | Change                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Interface  | English-only, left to right. `/ar/*` and `/en/*` redirect permanently (308) with the query string. User content in any language is isolated (`<bdi>`, `dir="auto"`, FSI/PDI). No visual redesign. |
| Logs       | Structured JSON (Pino) with a request id; secrets redacted by key and by `key=value` in text.                                                                                                     |
| Jobs       | pg-boss inside Postgres. Jobs enqueued in the same transaction as their cause; at least once; idempotent handlers; retries, dead letters, graceful stop.                                          |
| Email      | Sent by a job, not inside the request. Link tokens made at send time (none stored in payloads). One delivery per job (`email_deliveries`).                                                        |
| Audit      | Append-only, SHA-256 hash chain built by a trigger; `audit:verify`; daily anchor emailed to the owner, recorded, caught up after downtime, monitored.                                             |
| Roles      | `owner` (exactly one, server CLI only), `admin`, `moderator` (shown as Platform reviewer). Only the owner appoints or removes admins.                                                             |
| Governance | Admin appointment pending 24 hours, cancellable, owner emailed at request, cancel and activation. Reasons required.                                                                               |
| MFA        | Authenticator app (TOTP) with encrypted secrets, replay protection, rate limits, 10 recovery codes (keyed hashes). Required for staff. Sign-in in two steps.                                      |
| Step-up    | Sensitive actions need a code from the last 5 minutes.                                                                                                                                            |
| Recovery   | Owner break-glass: server CLI + sealed token. No HTTP route.                                                                                                                                      |
| Sessions   | List devices, log one out. Owner emailed when staff sign in from a new device.                                                                                                                    |
| Health     | `GET /admin/system-health` and a card on the admin home: audit anchor state, failed jobs.                                                                                                         |
| Screens    | Code step at sign-in, two-step setup with QR, recovery codes, devices, Staff and roles, emergency token, MFA prompt for staff.                                                                    |

## 2. Database migrations

Seven new migrations, `0002` to `0008`. All only add: no existing row is deleted or rewritten except the audit backfill, which adds chain values to existing audit rows. Tested on an empty database and on a database holding Phase 2 data (`migrations.int.test.ts`).

| Migration                 | Adds                                                         |
| ------------------------- | ------------------------------------------------------------ |
| 0002_email_deliveries     | delivery records                                             |
| 0003_audit_chain          | chain columns, backfill, triggers; actor FK becomes RESTRICT |
| 0004_owner_role           | `owner` role, one-owner index                                |
| 0005_mfa                  | MFA tables, session columns, `mfa_challenge` token purpose   |
| 0006_owner_recovery       | recovery tokens                                              |
| 0007_pending_role_changes | delayed appointments                                         |
| 0008_audit_anchors        | one anchor per day                                           |

**Order of operations for any shared environment:**

1. Backup: `pg_dump -Fc "$DATABASE_URL" > before-phase01.dump`, and check it restores.
2. Apply migrations as the schema owner: `pnpm --filter @efp/api db:migrate`.
3. Create or refresh the least-privilege API role: `psql "$OWNER_DATABASE_URL" -v app_role=efp_app -v app_password=… -f scripts/db-app-role.sql`.
4. Point the API's `DATABASE_URL` at `efp_app`.
5. Start the API. pg-boss creates its `pgboss` schema.
6. `node apps/api/dist/cli/audit-verify.js` must print `"ok": true`.
7. Bootstrap the owner (`docs/operations/owner-recovery.md`), then turn on MFA.

Details and rollback: `docs/operations/database-migrations.md`.

## 3. Environment variables

| Variable                     | New | Production requirement                                                                                                                                                       |
| ---------------------------- | --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                   | —   | **must be `production`**. Development and test modes are refused on non-local URLs.                                                                                          |
| `MFA_ENCRYPTION_KEY`         | yes | **required**, 32 random bytes base64 (`openssl rand -base64 32`). The public development key is refused. Keep it with the database secrets; losing it resets everyone's MFA. |
| `COOKIE_SECURE`              | —   | must be `true` (enforced)                                                                                                                                                    |
| `MAIL_TRANSPORT`, `SMTP_URL` | —   | `smtp` with a URL (enforced)                                                                                                                                                 |
| `MAIL_FROM`                  | —   | set a real sender on your domain (default is a localhost address)                                                                                                            |
| `TRUST_PROXY_HOPS`           | —   | **set to the number of proxies** in front of the API. With `0` behind a proxy, every visitor shares one IP: rate limits block everyone together and audit IPs are wrong.     |
| `HIBP_ENABLED`               | —   | recommended `true` (free breached-password check)                                                                                                                            |
| `LOG_LEVEL`                  | yes | `info`                                                                                                                                                                       |
| `LOG_PRETTY`                 | yes | ignored in production                                                                                                                                                        |
| `JOBS_WORKERS`               | yes | `true` on exactly the processes that should run jobs (the API)                                                                                                               |
| `JOBS_SCHEMA`                | yes | `pgboss`                                                                                                                                                                     |
| `JOBS_POLL_SECONDS`          | yes | `2`                                                                                                                                                                          |

## 4. New dependencies (all free, MIT)

| Package                              | Where     | Why                          |
| ------------------------------------ | --------- | ---------------------------- |
| pg-boss 12.42                        | api       | jobs                         |
| pino 10, pino-http 11, nestjs-pino 5 | api       | logs                         |
| otplib 13                            | api       | TOTP                         |
| qrcode 1.5                           | web       | QR code drawn in the browser |
| pino-pretty 13                       | api (dev) | readable development logs    |

Override: `cross-spawn ^7.1.1` (fixes advisories reached through `argon2 > cross-env`). `pnpm audit --prod`: no known vulnerabilities.

## 5. Security: guarantees and trust assumptions

**Guaranteed by code and tests:**

- Staff routes need the permission, an account with MFA, and a session opened with a code under the current enrolment. Sensitive actions also need a code from the last 5 minutes.
- Players get a plain 403 on staff routes.
- A TOTP code works once per account. Concurrent reuse loses.
- A sign-in challenge works once, for 5 minutes, and a new challenge cancels the old.
- Only one owner can exist (database index). No HTTP route can create, grant, remove or recover the owner.
- An admin appointment cannot take effect before 24 hours (server-side). A cancel and an apply cannot both win.
- Audit rows cannot be updated, deleted or truncated by any role through normal SQL. With the least-privilege role, the triggers cannot be disabled either.
- Secrets are refused in job payloads and audit metadata, and redacted from logs (tested against real flows).
- The application refuses to start in production with insecure settings, and refuses development settings on public URLs.

**Trust assumptions (not guaranteed):**

1. **A database superuser or the schema owner can rewrite the whole audit chain.** Only the emailed daily anchors detect it, and only for entries older than the last anchor. `audit:verify` is not yet run on a schedule from outside the server.
2. **Server shell access plus the emergency token gives owner recovery.** Both must be protected. Every use is emailed to the owner.
3. **`MFA_ENCRYPTION_KEY` and the database together** allow decrypting authenticator secrets. Keep them in different places where possible.
4. **The owner's mailbox** receives anchors and security notices. If it is compromised, those warnings are too.
5. **Email delivery is at least once**, not exactly once.

## 6. Operational requirements

- Postgres 16 with `sha256()` (built in), Redis 7. No extensions needed.
- The API process runs the job workers. Without a running API, no emails go out and no appointments activate (the hourly sweep catches up when it returns).
- Check **Admin → System health** weekly: anchor emailed, no failed jobs.
- Keep the daily anchor emails, and the owner's emergency token offline.
- After every migration, re-run `scripts/db-app-role.sql`.

## 7. Test results

Clean checkout of the branch, real Postgres and Redis, system Chrome.

| Suite                           | Baseline (`main`) | This branch |
| ------------------------------- | ----------------- | ----------- |
| Contracts                       | 25                | 25          |
| API unit and integration        | 119               | 254         |
| End-to-end (desktop and mobile) | 24                | 42          |
| **Total**                       | **168**           | **321**     |

Format, typecheck, lint, both builds and the schema drift check pass. The CI run on this pull request is the independent check, including the Docker job, which could not run in the build workspace.

## 8. Rollback and recovery

- **Code:** do not merge, or revert the merge commit. Nothing is deployed.
- **Database:** restore the backup taken before migrating (exact). Otherwise use a forward-fix migration. The audit-chain rollback SQL is in `docs/operations/database-migrations.md` and removes tamper evidence, so it needs the owner's approval.
- **Lost owner MFA:** `docs/operations/owner-recovery.md`.
- **Lost `MFA_ENCRYPTION_KEY`:** every user must set up MFA again. The owner does it through `owner:recover`.

## 9. Known limitations

- **No product path to reset MFA for anyone other than the owner.** A staff member or player who loses both the phone and the recovery codes is locked out. Staff can be safely _removed_ (role revocation needs no action from them), but not recovered. Today that takes a database script. **Proposed as the first Phase 02 task (P02-01).**
- Arabic search does not normalise letter forms.
- Names reject zero-width joiners (spoofing protection).
- Dates use a 12-hour clock.
- `audit:verify` is not scheduled.
- Staff new-device alerts compare browser and system only.
- No MFA for the future mobile app's tokens.

## 10. Technical debt

- next-intl still in 45 files (stage 2, Phase 02).
- `.next/types` in the web typecheck can break a local run with a stale build folder.
- Workers run inside the API process; a separate worker process is a later deployment option.
- End-to-end tests share one owner per run.
