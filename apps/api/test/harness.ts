import 'reflect-metadata';
import { Writable } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import type Redis from 'ioredis';
import { Logger } from 'nestjs-pino';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Clock } from '../src/common/clock';
import { LOG_DESTINATION } from '../src/common/logging/logging.module';
import { REDIS } from '../src/common/redis/redis.module';
import { DB, Database } from '../src/db/db.module';
import { JobsService } from '../src/modules/jobs/jobs.service';
import { Mailer, MemoryMailer } from '../src/modules/mail/mailer';
import { applyTestEnv } from './env';

export class FakeClock extends Clock {
  private current = new Date();

  now(): Date {
    return new Date(this.current);
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }

  reset(): void {
    this.current = new Date();
  }
}

export interface Harness {
  app: INestApplication;
  http: ReturnType<typeof request>;
  db: Database;
  redis: Redis;
  mailer: MemoryMailer;
  clock: FakeClock;
  /** Every log line written since the last reset, as newline-delimited JSON. */
  logs(): string;
  /** Runs every queued background job now, in this process, until the queues are empty. */
  drainJobs(): Promise<void>;
  reset(): Promise<void>;
  close(): Promise<void>;
}

/** Boots the real application (real Postgres and Redis) with a fake clock and an in-memory mailer. */
export async function createHarness(): Promise<Harness> {
  applyTestEnv();
  const mailer = new MemoryMailer();
  const clock = new FakeClock();
  const logLines: string[] = [];
  const logSink = new Writable({
    write(chunk: Buffer, _enc, done) {
      logLines.push(chunk.toString());
      done();
    },
  });

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Mailer)
    .useValue(mailer)
    .overrideProvider(Clock)
    .useValue(clock)
    .overrideProvider(LOG_DESTINATION)
    .useValue(logSink)
    .compile();

  const app = moduleRef.createNestApplication({ bodyParser: false, bufferLogs: true });
  app.useLogger(app.get(Logger));
  configureApp(app);
  await app.init();

  const db = app.get<Database>(DB);
  const redis = app.get<Redis>(REDIS);
  const jobs = app.get(JobsService);

  return {
    app,
    http: request(app.getHttpServer()),
    db,
    redis,
    mailer,
    clock,
    logs: () => logLines.join(''),
    async drainJobs() {
      await jobs.drain();
    },
    async reset() {
      logLines.length = 0;
      // audit_logs rejects TRUNCATE. Test databases only: replica mode (superuser) skips
      // user triggers for this one transaction, then the chain restarts at genesis.
      await db.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL session_replication_role = replica`);
        await tx.execute(
          sql`TRUNCATE users, email_deliveries, audit_anchors, mfa_reset_requests, game_identities, game_identity_events, game_id_verifications, game_id_appeals, game_id_conflicts, policy_acceptances, organizer_profiles, organizer_applications, organizer_events, organizer_appeals, sessions, auth_tokens, user_roles, audit_logs, media, player_profiles, clans, clan_applications, clan_memberships, clan_invitations, clan_join_requests, competitions, competition_rule_versions, rule_exceptions, rule_exception_notices, competition_staff, entries, entry_roster_members, entry_clan_snapshots, entry_roster_departures, entry_captains, stages, draws, fixtures, redraw_requests, fixture_results, advancement_ledger, standing_groups, standings, playoffs RESTART IDENTITY CASCADE`,
        );
        await tx.execute(
          sql`UPDATE audit_chain_head SET seq = 0, hash = repeat('0', 64) WHERE id = 1`,
        );
      });
      await jobs.deleteAllJobs();
      await redis.flushdb();
      mailer.clear();
      clock.reset();
    },
    async close() {
      await app.close();
    },
  };
}

/**
 * Extracts the `token` query parameter from the last email sent to an address.
 * Runs queued jobs first: emails are sent by a background job, not by the request.
 */
export async function tokenFromMail(h: Harness, to: string, path?: string): Promise<string> {
  await h.drainJobs();
  const msg = [...h.mailer.sent]
    .reverse()
    .find((m) => m.to.toLowerCase() === to.toLowerCase() && (!path || m.text.includes(`${path}?`)));
  if (!msg) throw new Error(`No email sent to ${to}`);
  const match = /token=([A-Za-z0-9_-]+)/.exec(msg.text);
  if (!match?.[1]) throw new Error('No token in email');
  return match[1];
}

/** Returns the session cookie pair ("name=value") from a response, or undefined. */
export function sessionCookie(res: request.Response): string | undefined {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return raw?.find((c) => c.startsWith('efp_session='))?.split(';')[0];
}

export const validUser = {
  email: 'player.one@example.com',
  username: 'PlayerOne',
  password: 'correct horse battery',
};
