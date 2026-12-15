# Background jobs: pg-boss compared with BullMQ

- **Date:** 15 Dec 2026.
- **Decision:** O-45, open. The owner is "open to pg-boss, not unconditional".
- **My recommendation:** **pg-boss**, as the only job system.

## 1. What exists today

**There is no job system in the repository.** Redis is used for rate limits only, and is planned for WebSocket fan-out and caching. Nothing runs on a schedule. So this is a choice between two new options, not a migration.

## 2. What our workflows need

| Workflow                                                                             | Requirement                                                                         |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Result finalization → advance the bracket, recompute standings, rating entry, notify | The jobs must exist **if and only if** the finalization committed (AC-28, S10, S20) |
| Dispute opened in one transaction (AC-10) → notify and assign                        | Same                                                                                |
| Deadlines: check-in close, confirmation and dispute escalation, appeal windows       | Exact scheduled times, survive restarts, testable with a fake clock                 |
| Reminders and push sending                                                           | Retries, a dead-letter queue, throttling                                            |
| Nightly reconciliation; daily rating period                                          | Cron                                                                                |
| Volume, year 1                                                                       | Thousands to tens of thousands of jobs a day (Part 09)                              |

The first two rows decide it. Our most important jobs are **consequences of a database transaction**.

## 3. Comparison

| Criterion                     | pg-boss (PostgreSQL)                                                                                                                                                                                                            | BullMQ (Redis)                                                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Transactional integration** | Jobs can be created inside the application's own database transaction: `send()` takes a `db` option, and if the transaction rolls back, so does the job. The project lists ready adapters for Drizzle, Knex, Kysely and Prisma. | **Not possible.** Redis cannot join a Postgres transaction. We would need our own outbox table plus a relay process to copy rows to Redis, which is a second moving part to build and monitor.     |
| Reliability and durability    | Data sits in Postgres, with the same backups and point-in-time recovery as the rest of our data                                                                                                                                 | BullMQ's production guide asks for Redis persistence (preferably AOF) and `maxmemory-policy noeviction`, otherwise jobs can be lost. Some managed and serverless Redis offerings are incompatible. |
| Scheduling                    | Delayed jobs (`startAfter`), cron schedules                                                                                                                                                                                     | Delayed jobs, repeatable jobs, cron                                                                                                                                                                |
| Retries                       | Retry limits, backoff                                                                                                                                                                                                           | Retries, backoff strategies                                                                                                                                                                        |
| Idempotency                   | Singleton and throttle keys; **plus our own unique database constraints in the same database**                                                                                                                                  | Job IDs for deduplication; our effects still need database constraints                                                                                                                             |
| Concurrency                   | Workers use `SKIP LOCKED`. Concurrency per worker, plus group-based limits.                                                                                                                                                     | Concurrency per worker, rate limiters, groups (Pro)                                                                                                                                                |
| Dead-letter handling          | A `deadLetter` queue option per job or queue                                                                                                                                                                                    | Failed-job sets; a dead-letter is done by convention                                                                                                                                               |
| Monitoring                    | Its tables can be queried with SQL; an official dashboard package exists in the repo; we add our own `/admin/jobs`                                                                                                              | Bull Board and other UIs; Redis metrics                                                                                                                                                            |
| PostgreSQL workload           | Adds polling queries and job rows. At thousands to tens of thousands of jobs a day this is small. It needs archive and retention settings so job tables stay small.                                                             | None                                                                                                                                                                                               |
| Redis use                     | None for jobs. Redis keeps its other roles: rate limits, pub/sub, cache.                                                                                                                                                        | Main store. Redis becomes durable state that we must persist and back up.                                                                                                                          |
| Throughput ceiling            | Lower than Redis, but far above our needs. Revisit above about 1M jobs a day.                                                                                                                                                   | Very high                                                                                                                                                                                          |
| Operations                    | Nothing new to run                                                                                                                                                                                                              | The Redis configuration becomes critical (persistence, eviction policy, memory)                                                                                                                    |
| Maintenance                   | One library; migrations of its schema on upgrade                                                                                                                                                                                | One library plus outbox relay code                                                                                                                                                                 |

## 4. Why pg-boss fits our competition workflows

1. **Correctness by construction.**
   - "Finalize the result" and "advance the bracket" commit together, or neither does.
   - With BullMQ we would rebuild that guarantee with an outbox, which is exactly what pg-boss already is.
2. **One source of truth for recovery.**
   - A point-in-time restore of Postgres also restores the job state that matches the data.
   - With Redis-held jobs, a restore can leave jobs that point at data that no longer exists, or miss jobs for data that does.
3. **Fewer critical systems.**
   - Redis stays a helper (rate limits, fan-out, cache). Losing it never loses a competition consequence.
4. **Testability.**
   - Integration tests already run on real Postgres.
   - Jobs created in the same test transaction, plus a fake clock, test S10, S20 and every deadline rule directly.

**Not two job systems.** BullMQ is not added next to pg-boss. If job volume ever passes what Postgres handles comfortably, the switch is possible later: handlers are idempotent and the job API sits behind our own `jobs` module interface.

## 5. Conditions attached to the recommendation

- **Version check.** The version we adopt must include transactional `send` with the Drizzle adapter. A third-party comparison says it arrived in v12.17 (April 2026). The exact version is checked against the changelog at install time.
- **Retention.** Archive and retention settings are set from day one, and job table sizes are on the metrics dashboard.
- **One interface.** All enqueueing goes through `jobs.enqueue(tx, name, payload, { key })`, so no module talks to pg-boss directly.
- **Pooling.** Workers run in a separate process (`main.worker.ts`) with their own database connection limit, so jobs never starve API connections.
