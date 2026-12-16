# Database migrations: applying, testing and rolling back

- **Tool:** Drizzle migrations in `apps/api/drizzle/`, applied in order by `pnpm --filter @efp/api db:migrate` (or `node dist/db/migrate.js`). Applied migrations are recorded in the `drizzle` schema; running again applies nothing new.
- **Rule:** never edit a migration that has been merged. Never drop or reset a database that is not a `_test` or `_e2e` database without the owner's explicit approval.

## How Phase 01 migrations were tested

| Test                                                | What it proves                                                                                                                                                                                                             |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Global test setup (`apps/api/test/global-setup.ts`) | All migrations apply to an empty database                                                                                                                                                                                  |
| `migrations.int.test.ts`                            | Starting from the Phase 2 schema (0000–0001) **with data in it** (users, roles, an Arabic display name, audit entries), migrations 0002–0007 keep every row and chain the existing audit entries; running again is a no-op |
| CI drift check                                      | `schema.ts` and the migrations match                                                                                                                                                                                       |

## Phase 01 migrations

| Migration                 | Change                                                                                    | Data effect                                              | Reversible by                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 0002_email_deliveries     | New table                                                                                 | None                                                     | `DROP TABLE email_deliveries`                                                                          |
| 0003_audit_chain          | Adds `seq`, `prev_hash`, `hash`; backfills the chain; triggers; actor FK becomes RESTRICT | Existing audit rows get chain values (content unchanged) | See "Rolling back 0003"                                                                                |
| 0004_owner_role           | Role check allows `owner`; one-owner index                                                | None                                                     | Remove owner rows first, then restore the old check and drop the index                                 |
| 0005_mfa                  | `user_mfa`, `mfa_recovery_codes`; session columns; `mfa_challenge` token purpose          | None                                                     | Drop the two tables and the two columns, restore the old check (after deleting `mfa_challenge` tokens) |
| 0006_owner_recovery       | `owner_recovery_tokens`                                                                   | None                                                     | `DROP TABLE owner_recovery_tokens`                                                                     |
| 0007_pending_role_changes | `pending_role_changes`                                                                    | None                                                     | `DROP TABLE pending_role_changes`                                                                      |

All of them only add. None deletes or rewrites existing user data.

## Before applying in any shared environment

1. Take a backup and confirm it restores: `pg_dump -Fc "$DATABASE_URL" > before-phase01.dump`, then `pg_restore` it into a scratch database and count rows in `users`.
2. Apply the migrations as the schema owner.
3. Re-run `scripts/db-app-role.sql` so the API role gets grants on the new tables.
4. Run `node apps/api/dist/cli/audit-verify.js`. It must report `"ok": true`.

## Rolling back

**Preferred: restore the backup** taken in step 1 and deploy the previous release. This is the only rollback that is exact. Data written after the backup is lost, so decide quickly.

**Forward fix** (when data written since must be kept): write a new migration that undoes the change. Do not edit or delete the applied migration files.

**Rolling back 0003** (the audit chain) needs care, because the triggers block changes to `audit_logs`:

```sql
BEGIN;
DROP TRIGGER audit_logs_no_update_delete ON audit_logs;
DROP TRIGGER audit_logs_no_truncate ON audit_logs;
DROP TRIGGER audit_logs_chain ON audit_logs;
DROP TRIGGER audit_chain_head_no_delete ON audit_chain_head;
ALTER TABLE audit_logs DROP CONSTRAINT ck_audit_chained;
ALTER TABLE audit_logs DROP COLUMN seq, DROP COLUMN prev_hash, DROP COLUMN hash;
DROP TABLE audit_chain_head;
DROP FUNCTION audit_logs_chain(), audit_logs_reject_change(), audit_entry_hash(text, text),
  audit_entry_canonical(bigint, text, uuid, uuid, text, text, text, jsonb, text, timestamptz);
COMMIT;
```

This removes the tamper evidence. Only do it with the owner's approval, and record why.

## The jobs schema

pg-boss creates and upgrades its own `pgboss` schema when the API starts. It is not part of the Drizzle migrations. Removing it drops every queued job, including pending admin appointments (the hourly sweep re-applies due appointments from `pending_role_changes`, so none are lost).
