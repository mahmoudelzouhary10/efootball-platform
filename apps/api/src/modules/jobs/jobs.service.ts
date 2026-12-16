import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { fromDrizzle, PgBoss } from 'pg-boss';
import type { ConstructorOptions } from 'pg-boss';
import { isSensitiveKey } from '../../common/logging/redact';
import { APP_CONFIG, AppConfig } from '../../config/env';
import type { Tx } from '../../db/db.module';
import { AnyJobDefinition, JobDefinition, Jobs } from './job-definitions';

export interface JobContext {
  id: string;
  /** 0 on the first attempt. */
  retryCount: number;
}

export type JobHandler<T> = (data: T, job: JobContext) => Promise<void>;

export interface EnqueueOptions {
  /** The open transaction: the job exists only if this transaction commits. */
  tx?: Tx;
  /** Run no earlier than this (the job sits in the queue until then). */
  startAfter?: Date;
}

/** pg-boss settings shared by the service and the job-system tests. */
export function bossOptions(cfg: AppConfig): ConstructorOptions {
  return {
    connectionString: cfg.DATABASE_URL,
    schema: cfg.JOBS_SCHEMA,
    application_name: 'efp-jobs',
    max: 5,
    // Supervision expires crashed attempts and moves exhausted jobs to their dead-letter queue.
    supervise: true,
    schedule: true,
  };
}

/**
 * The background job runtime (pg-boss, inside Postgres).
 *
 * - `enqueue(def, data, { tx })` writes the job in the caller's transaction, so a change and the
 *   work it causes commit or roll back together (transactional outbox).
 * - Delivery is at least once. Handlers must be idempotent.
 * - Workers run only when JOBS_WORKERS is true (the API process). Tests and CLI tools leave it
 *   off; tests run queued jobs with `drain()`.
 */
@Injectable()
export class JobsService implements OnModuleInit, OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Jobs');
  private readonly boss: PgBoss;
  private readonly handlers = new Map<string, JobHandler<unknown>>();
  private started = false;

  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig) {
    this.boss = new PgBoss(bossOptions(cfg));
    // pg-boss reports connection problems here and keeps retrying; never crash the process on them.
    this.boss.on('error', (err) => this.logger.error(`pg-boss: ${err.message}`));
  }

  async onModuleInit(): Promise<void> {
    await this.boss.start();
    this.started = true;
    for (const def of Object.values(Jobs) as AnyJobDefinition[]) await this.ensureQueue(def);
  }

  /** Registers the handler for a queue. Call from a module's onModuleInit. */
  register<T>(def: JobDefinition<T>, handler: JobHandler<T>): void {
    if (this.handlers.has(def.name)) throw new Error(`Job handler already registered: ${def.name}`);
    this.handlers.set(def.name, handler as JobHandler<unknown>);
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.cfg.JOBS_WORKERS) return;
    for (const def of Object.values(Jobs) as AnyJobDefinition[]) {
      const handler = this.handlers.get(def.name);
      if (!handler) continue;
      await this.boss.work(
        def.name,
        { pollingIntervalSeconds: this.cfg.JOBS_POLL_SECONDS, localConcurrency: 2 },
        async ([job]) => {
          if (!job) return;
          await this.run(def.name, handler, job, false);
        },
      );
      if (def.cron) await this.boss.schedule(def.name, def.cron, {}, { tz: 'UTC' });
    }
    this.logger.log(`Workers started for ${this.handlers.size} queues`);
  }

  async enqueue<T>(def: JobDefinition<T>, data: T, opts: EnqueueOptions = {}): Promise<string> {
    assertNoSecrets(data);
    const id = await this.boss.send(def.name, data as object, {
      ...(opts.tx ? { db: fromDrizzle(opts.tx, sql) } : {}),
      ...(opts.startAfter ? { startAfter: opts.startAfter } : {}),
    });
    if (!id) throw new Error(`pg-boss did not accept a ${def.name} job`);
    return id;
  }

  /**
   * Runs queued jobs in this process until every queue is empty (jobs scheduled for later are
   * left alone). Uses the same handlers and the same complete/fail path as the workers.
   */
  async drain(): Promise<number> {
    let processed = 0;
    for (let pass = 0; pass < 20; pass++) {
      let ranThisPass = 0;
      for (const [name, handler] of this.handlers) {
        const batch = await this.boss.fetch(name, { batchSize: 25 });
        for (const job of batch) {
          await this.run(name, handler, job, true).catch(() => undefined);
          ranThisPass += 1;
        }
      }
      processed += ranThisPass;
      if (ranThisPass === 0) return processed;
    }
    throw new Error('Job queues did not drain (a handler keeps enqueuing work)');
  }

  /**
   * Per queue: jobs waiting to retry, jobs that failed for good, and jobs in the dead-letter
   * queue. For the staff health view. Reads pg-boss's own tables.
   */
  async health(): Promise<
    { queue: string; retrying: number; failed: number; deadLetter: number }[]
  > {
    const names = (Object.values(Jobs) as AnyJobDefinition[]).map((d) => d.name);
    const res = await this.boss.getDb().executeSql(
      `SELECT name, state, count(*)::int AS n FROM ${this.cfg.JOBS_SCHEMA}.job
       WHERE state IN ('retry', 'failed', 'created') GROUP BY name, state`,
    );
    const rows = res.rows as { name: string; state: string; n: number }[];
    const count = (name: string, state: string) =>
      rows.find((r) => r.name === name && r.state === state)?.n ?? 0;
    return names.map((name) => ({
      queue: name,
      retrying: count(name, 'retry'),
      failed: count(name, 'failed'),
      deadLetter: count(`${name}.dead`, 'created'),
    }));
  }

  /** Test support: removes every job from every queue. */
  async deleteAllJobs(): Promise<void> {
    await this.boss.deleteAllJobs();
  }

  async onApplicationShutdown(): Promise<void> {
    if (!this.started) return;
    // Graceful: wait for running handlers to finish, then close the pool.
    await this.boss.stop({ graceful: true, timeout: 20_000, close: true });
    this.started = false;
  }

  private async run(
    name: string,
    handler: JobHandler<unknown>,
    job: { id: string; data: unknown; retryCount?: number },
    /** true when we fetched the job ourselves (drain); pg-boss workers complete jobs themselves. */
    manual: boolean,
  ): Promise<void> {
    const started = Date.now();
    try {
      await handler(job.data, { id: job.id, retryCount: job.retryCount ?? 0 });
      if (manual) await this.boss.complete(name, job.id);
      this.logger.debug(`${name} ${job.id} done in ${Date.now() - started} ms`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`${name} ${job.id} failed: ${message}`);
      if (manual) await this.boss.fail(name, job.id, { message });
      // Re-throw for pg-boss workers, which record the failure and schedule the retry.
      throw err;
    }
  }

  private async ensureQueue(def: AnyJobDefinition): Promise<void> {
    const deadLetter = def.deadLetter ? `${def.name}.dead` : undefined;
    if (deadLetter && !(await this.boss.getQueue(deadLetter))) {
      await this.boss.createQueue(deadLetter, { retryLimit: 0 });
    }
    const options = {
      retryLimit: def.retryLimit,
      retryDelay: def.retryDelay,
      retryBackoff: def.retryBackoff,
      expireInSeconds: def.expireInSeconds,
      ...(deadLetter ? { deadLetter } : {}),
    };
    if (await this.boss.getQueue(def.name)) await this.boss.updateQueue(def.name, options);
    else await this.boss.createQueue(def.name, options);
  }
}

/** Job payloads are stored in the database. Refuse anything that looks like a secret. */
export function assertNoSecrets(value: unknown, path = 'data'): void {
  if (value === null || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (isSensitiveKey(k))
      throw new Error(`Refusing to store a secret in a job payload: ${path}.${k}`);
    assertNoSecrets(v, `${path}.${k}`);
  }
}
