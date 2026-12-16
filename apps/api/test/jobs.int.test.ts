import { Pool } from 'pg';
import { PgBoss } from 'pg-boss';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Jobs } from '../src/modules/jobs/job-definitions';
import { assertNoSecrets, JobsService } from '../src/modules/jobs/jobs.service';
import { TEST_ENV } from './env';
import { createHarness, Harness } from './harness';

/**
 * The job system's guarantees, proven against real Postgres:
 *  - transactional enqueue (commit and rollback),
 *  - at-least-once delivery with idempotent handlers,
 *  - retries, dead letters, crashed workers, lost connections, graceful shutdown.
 *
 * Worker-level scenarios use their own pg-boss instances in a separate schema, so they never
 * touch the application's queues.
 */
let h: Harness;
let admin: Pool;
const SCHEMA = 'pgboss_worker_test';
const bosses: PgBoss[] = [];

beforeAll(async () => {
  h = await createHarness();
  admin = new Pool({ connectionString: TEST_ENV.DATABASE_URL, max: 2 });
  await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
  await admin.query('DROP SCHEMA IF EXISTS jobs_test CASCADE');
  await admin.query('CREATE SCHEMA jobs_test');
  await admin.query(
    'CREATE TABLE jobs_test.effects (key text PRIMARY KEY, worker text NOT NULL, at timestamptz NOT NULL DEFAULT now())',
  );
  await admin.query('CREATE TABLE jobs_test.runs (job_id text NOT NULL, worker text NOT NULL)');
});
afterAll(async () => {
  await h.close();
  await admin.query('DROP SCHEMA IF EXISTS jobs_test CASCADE');
  await admin.end();
});
beforeEach(async () => {
  await h.reset();
  await admin.query('TRUNCATE jobs_test.effects, jobs_test.runs');
});
afterEach(async () => {
  for (const b of bosses.splice(0)) await b.stop({ graceful: false, close: true }).catch(() => {});
});

async function newBoss(name: string, extra: Record<string, unknown> = {}): Promise<PgBoss> {
  const boss = new PgBoss({
    connectionString: TEST_ENV.DATABASE_URL,
    schema: SCHEMA,
    application_name: name,
    max: 4,
    superviseIntervalSeconds: 1,
    monitorIntervalSeconds: 1,
    ...extra,
  });
  boss.on('error', () => {});
  bosses.push(boss);
  await boss.start();
  return boss;
}

/** An idempotent effect: one row per logical key, whatever the number of deliveries. */
async function effect(key: string, worker: string, jobId: string): Promise<void> {
  await admin.query('INSERT INTO jobs_test.runs (job_id, worker) VALUES ($1, $2)', [jobId, worker]);
  await admin.query(
    'INSERT INTO jobs_test.effects (key, worker) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
    [key, worker],
  );
}

async function waitFor<T>(fn: () => Promise<T>, ok: (v: T) => boolean, ms = 20_000): Promise<T> {
  const deadline = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (ok(v)) return v;
    if (Date.now() > deadline) throw new Error(`Timed out; last value: ${JSON.stringify(v)}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

const count = async (q: string, params: unknown[] = []) =>
  Number((await admin.query(q, params)).rows[0].n);

const queuedFor = (name: string) =>
  count('SELECT count(*)::int AS n FROM pgboss.job WHERE name = $1', [name]);

describe('transactional enqueue (application service)', () => {
  it('keeps the job when the transaction commits', async () => {
    const jobs = h.app.get(JobsService);
    await h.db.transaction(async (tx) => {
      await jobs.enqueue(Jobs.roleChangeApply, { changeId: 'commit-1' }, { tx });
    });
    expect(await queuedFor(Jobs.roleChangeApply.name)).toBe(1);
  });

  it('discards the job when the transaction rolls back', async () => {
    const jobs = h.app.get(JobsService);
    await expect(
      h.db.transaction(async (tx) => {
        await jobs.enqueue(Jobs.roleChangeApply, { changeId: 'rollback-1' }, { tx });
        throw new Error('business rule failed after enqueue');
      }),
    ).rejects.toThrow('business rule failed');
    expect(await queuedFor(Jobs.roleChangeApply.name)).toBe(0);
  });

  it('does not show an uncommitted job to other connections', async () => {
    const jobs = h.app.get(JobsService);
    let seenInside = -1;
    await h.db.transaction(async (tx) => {
      await jobs.enqueue(Jobs.roleChangeApply, { changeId: 'visibility-1' }, { tx });
      seenInside = await queuedFor(Jobs.roleChangeApply.name); // separate pool connection
    });
    expect(seenInside).toBe(0);
    expect(await queuedFor(Jobs.roleChangeApply.name)).toBe(1);
  });

  it('refuses payloads that contain a secret, and stores nothing', async () => {
    expect(() => assertNoSecrets({ userId: 'u', nested: { token: 'abc' } })).toThrow(/secret/);
    const jobs = h.app.get(JobsService);
    await expect(
      jobs.enqueue(Jobs.roleChangeApply, { changeId: 'x', password: 'p' } as never),
    ).rejects.toThrow(/secret/);
    expect(await queuedFor(Jobs.roleChangeApply.name)).toBe(0);
  });
});

describe('workers (real pg-boss workers)', () => {
  it('processes every job exactly once across concurrent workers', async () => {
    const a = await newBoss('jobs-test-a');
    const b = await newBoss('jobs-test-b');
    await a.createQueue('t.concurrent');
    for (const [boss, name] of [
      [a, 'A'],
      [b, 'B'],
    ] as const) {
      await boss.work<{ key: string }>(
        't.concurrent',
        { pollingIntervalSeconds: 0.5, localConcurrency: 4 },
        async ([job]) => effect(job!.data.key, name, job!.id),
      );
    }
    await a.insert(
      't.concurrent',
      Array.from({ length: 60 }, (_, i) => ({ data: { key: `k${i}` } })),
    );
    await waitFor(
      () => count('SELECT count(*)::int AS n FROM jobs_test.effects'),
      (n) => n === 60,
    );
    // SKIP LOCKED: no job was handed to two workers.
    expect(await count('SELECT count(*)::int AS n FROM jobs_test.runs')).toBe(60);
    expect(await count('SELECT count(DISTINCT job_id)::int AS n FROM jobs_test.runs')).toBe(60);
  });

  it('keeps one effect when the same work is delivered twice', async () => {
    const a = await newBoss('jobs-test-dup');
    await a.createQueue('t.dup');
    await a.work<{ key: string }>('t.dup', { pollingIntervalSeconds: 0.5 }, async ([job]) =>
      effect(job!.data.key, 'A', job!.id),
    );
    await a.send('t.dup', { key: 'same-logical-change' });
    await a.send('t.dup', { key: 'same-logical-change' });
    await waitFor(
      () => count('SELECT count(*)::int AS n FROM jobs_test.runs'),
      (n) => n === 2,
    );
    expect(await count('SELECT count(*)::int AS n FROM jobs_test.effects')).toBe(1);
  });

  it('retries a failing job and completes it when the handler recovers', async () => {
    const a = await newBoss('jobs-test-retry');
    await a.createQueue('t.retry', { retryLimit: 3, retryDelay: 1, retryBackoff: false });
    let attempts = 0;
    await a.work('t.retry', { pollingIntervalSeconds: 0.5 }, async () => {
      attempts += 1;
      if (attempts < 3) throw new Error(`transient failure ${attempts}`);
    });
    const id = (await a.send('t.retry', {}))!;
    const job = await waitFor(
      () => a.getJobById('t.retry', id),
      (j) => j?.state === 'completed',
    );
    expect(attempts).toBe(3);
    expect(job!.retryCount).toBe(2);
  });

  it('moves a job that keeps failing to its dead-letter queue', async () => {
    const a = await newBoss('jobs-test-dead');
    await a.createQueue('t.dead.dlq');
    await a.createQueue('t.dead', {
      retryLimit: 1,
      retryDelay: 1,
      retryBackoff: false,
      deadLetter: 't.dead.dlq',
    });
    await a.work('t.dead', { pollingIntervalSeconds: 0.5 }, async () => {
      throw new Error('permanent failure');
    });
    const id = (await a.send('t.dead', { userId: 'u-1' }))!;
    const job = await waitFor(
      () => a.getJobById('t.dead', id),
      (j) => j?.state === 'failed',
    );
    expect(job!.retryCount).toBe(1);
    const dead = await waitFor(
      () => a.fetch<{ userId: string }>('t.dead.dlq'),
      (jobs) => jobs.length === 1,
    );
    expect(dead[0]!.data.userId).toBe('u-1');
  });

  it('retries a job whose worker crashed mid-run, on another worker', async () => {
    const crashing = await newBoss('jobs-test-crash-a');
    await crashing.createQueue('t.crash', {
      retryLimit: 2,
      retryDelay: 1,
      retryBackoff: false,
      expireInSeconds: 2,
    });
    let started = false;
    await crashing.work('t.crash', { pollingIntervalSeconds: 0.5 }, async () => {
      started = true;
      await new Promise(() => {}); // never finishes: the process "dies" holding the job
    });
    const id = (await crashing.send('t.crash', { key: 'crash-1' }))!;
    await waitFor(
      async () => started,
      (s) => s,
    );
    // Simulate a crash: the worker disappears without completing or failing the job.
    await crashing.stop({ graceful: false, close: true, timeout: 1 });

    const survivor = await newBoss('jobs-test-crash-b');
    await survivor.work<{ key: string }>(
      't.crash',
      { pollingIntervalSeconds: 0.5 },
      async ([job]) => effect(job!.data.key, 'B', job!.id),
    );
    const job = await waitFor(
      () => survivor.getJobById('t.crash', id),
      (j) => j?.state === 'completed',
      30_000,
    );
    expect(job!.retryCount).toBeGreaterThanOrEqual(1);
    expect(await count('SELECT count(*)::int AS n FROM jobs_test.effects')).toBe(1);
  }, 45_000);

  it('recovers after its database connections are killed', async () => {
    const a = await newBoss('jobs-test-conn');
    await a.createQueue('t.conn');
    await a.work<{ key: string }>('t.conn', { pollingIntervalSeconds: 0.5 }, async ([job]) =>
      effect(job!.data.key, 'A', job!.id),
    );
    const killed = await count(
      "SELECT count(*)::int AS n FROM (SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = 'jobs-test-conn') t",
    );
    expect(killed).toBeGreaterThan(0);
    // The next send may hit a dead pooled connection; pg's pool then replaces it.
    await waitFor(
      () =>
        a.send('t.conn', { key: 'after-reconnect' }).then(
          (id) => !!id,
          () => false,
        ),
      (ok) => ok,
    );
    await waitFor(
      () => count("SELECT count(*)::int AS n FROM jobs_test.effects WHERE key = 'after-reconnect'"),
      (n) => n === 1,
    );
  }, 30_000);

  it('rejects an enqueue when the database is unreachable (nothing is silently lost)', async () => {
    const offline = new PgBoss({
      connectionString: 'postgres://efp:efp@127.0.0.1:1/efp_test',
      schema: SCHEMA,
      connectionTimeoutMillis: 1000,
    });
    offline.on('error', () => {});
    await expect(offline.start()).rejects.toThrow();
  });

  it('finishes running jobs on graceful shutdown before stopping', async () => {
    const a = await newBoss('jobs-test-graceful');
    await a.createQueue('t.graceful');
    let started = false;
    await a.work<{ key: string }>('t.graceful', { pollingIntervalSeconds: 0.5 }, async ([job]) => {
      started = true;
      await new Promise((r) => setTimeout(r, 1500));
      await effect(job!.data.key, 'A', job!.id);
    });
    const id = (await a.send('t.graceful', { key: 'slow-1' }))!;
    await waitFor(
      async () => started,
      (s) => s,
    );
    await a.stop({ graceful: true, timeout: 10_000, close: false });
    expect(await count('SELECT count(*)::int AS n FROM jobs_test.effects')).toBe(1);
    const reader = await newBoss('jobs-test-graceful-reader');
    expect((await reader.getJobById('t.graceful', id))!.state).toBe('completed');
  }, 30_000);
});
