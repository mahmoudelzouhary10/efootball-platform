# Audit log: guarantees, limits, operations

- **Since:** migration `0003_audit_chain` (Phase 01, task P01-05).
- **Code:** `apps/api/src/modules/audit/`, triggers in `apps/api/drizzle/0003_audit_chain.sql`.

## What it is

Every sensitive action writes one row to `audit_logs` in the same transaction as the change. A database trigger gives each row:

- `seq`: its position, 1, 2, 3 … with no gaps.
- `prev_hash`: the hash of the row before it. The first row points to 64 zeros.
- `hash`: SHA-256 over `prev_hash` and the row's canonical content (seq, id, actor, action, target, metadata, ip, created_at in UTC to the microsecond).

Changing, removing or reordering any row breaks every hash after it.

## What it protects against

| Threat                                                           | Protection                                                                                                                                                | Proven by                         |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| A bug or attacker in the application changes or deletes entries  | Triggers reject `UPDATE`, `DELETE` and `TRUNCATE` on `audit_logs`, for every role, including the table owner                                              | `audit.int.test.ts` › append-only |
| Concurrent writes corrupt the order                              | The trigger locks the single chain-head row; writers queue; `uq_audit_prev_hash` makes a fork impossible                                                  | 100 concurrent writers test       |
| The application role disables the triggers                       | In production the API connects as a role that owns no table (`scripts/db-app-role.sql`), so it cannot `ALTER TABLE … DISABLE TRIGGER` or use replica mode | least-privilege role test         |
| Someone with database access edits, deletes or truncates entries | `audit:verify` recomputes every hash **in Node** and reports the first broken position                                                                    | tamper-detection tests            |
| Secrets end up in the trail                                      | `AuditService.record` refuses metadata keys that look like secrets (password, token, code, secret, key …)                                                 | append-only › secret test         |

## What it does NOT protect against (trust assumptions)

Hash chaining makes tampering **detectable**. It does not make the database tamper-proof.

1. **A database superuser or the schema owner can rewrite the whole chain.** They can bypass the triggers, change a row, and recompute every later hash and the head. `audit:verify` will then pass. This is shown by the test "a full rewrite of the chain passes verify, but not the anchor".
2. **The defence against (1) is the anchor.** Each day the `audit.anchor` job emails the owner the chain head (`seq` and `hash`). That email lives outside the database. A rewrite before that point no longer matches: `audit:verify --anchor <seq>:<hash>` fails. Rows written after the last anchor are not covered until the next one.
3. **Deleting the newest rows is detected** (the head no longer matches), unless the attacker also rewrites the head, which falls under (1) and is caught by the next anchor check.
4. **The anchors are only as safe as the owner's mailbox.** Keep them; do not forward them to the server's own account.
5. **Detection needs someone to run it.** Nothing runs `audit:verify` automatically yet.

## Operating it

```bash
# Verify the chain (exit code 0 = valid, 2 = broken)
pnpm --filter @efp/api build
node apps/api/dist/cli/audit-verify.js

# Also check an anchor from an "audit log anchor" email
node apps/api/dist/cli/audit-verify.js --anchor 1204:9f2c…
```

**Production database roles.** Run migrations as the schema owner. Run the API as the least-privilege role created by `scripts/db-app-role.sql`, and re-run that script after every migration. The API logs a warning at start-up when it connects as a superuser or as the table owner.

**If verify reports a break:** treat it as a security incident. Do not "repair" the chain. Preserve a database snapshot, note the reported `seq` and reason, compare with the latest anchors, and find out who had database access.

## Future options for independent verification (not built)

- Publish each daily anchor somewhere append-only that the platform does not control (for example a signed commit to a separate repository, or a public timestamping service).
- Ship audit rows to write-once object storage (object lock) as they are written.
- Run `audit:verify` on a schedule from a separate machine and alert on failure.
- A separate verifier role with read-only access, held by someone other than the database administrator.
