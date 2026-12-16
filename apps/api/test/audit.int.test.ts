import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuditChainService, GENESIS_HASH } from '../src/modules/audit/audit-chain.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { TEST_ENV } from './env';
import { createHarness, Harness } from './harness';

let h: Harness;
let audit: AuditService;
let chain: AuditChainService;

beforeAll(async () => {
  h = await createHarness();
  audit = h.app.get(AuditService);
  chain = h.app.get(AuditChainService);
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

/** Drizzle wraps database errors; the server's message is on `cause`. */
async function rejectsWith(p: Promise<unknown>, re: RegExp): Promise<void> {
  const err = await p.then(
    () => null,
    (e: unknown) => e as { message: string; cause?: { message: string } },
  );
  expect(err, 'expected the statement to fail').not.toBeNull();
  expect(`${err!.message} ${err!.cause?.message ?? ''}`).toMatch(re);
}

async function write(n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    await audit.record({
      actorUserId: null,
      action: 'test.event',
      targetType: 'thing',
      targetId: `t-${i}`,
      metadata: { i, note: 'Arabic content: لاعب', nested: { b: 2, a: 1 } },
      ip: '203.0.113.7',
    });
  }
}

/** Superuser-only: bypasses the triggers, as a database administrator could. */
async function tamper(statement: ReturnType<typeof sql>): Promise<void> {
  await h.db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL session_replication_role = replica`);
    await tx.execute(statement);
  });
}

describe('hash chain', () => {
  it('chains every entry in order and verifies', async () => {
    await write(5);
    const rows = await h.db.execute<{ seq: string; prev_hash: string; hash: string }>(
      sql`SELECT seq::text, prev_hash, hash FROM audit_logs ORDER BY seq`,
    );
    expect(rows.rows.map((r) => Number(r.seq))).toEqual([1, 2, 3, 4, 5]);
    expect(rows.rows[0]!.prev_hash).toBe(GENESIS_HASH);
    for (let i = 1; i < 5; i++) expect(rows.rows[i]!.prev_hash).toBe(rows.rows[i - 1]!.hash);

    const report = await chain.verify();
    expect(report).toMatchObject({ ok: true, entries: 5, headSeq: 5, firstBreak: null });
    expect(report.headHash).toBe(rows.rows[4]!.hash);
  });

  it('verifies an empty chain', async () => {
    expect(await chain.verify()).toMatchObject({ ok: true, entries: 0, headHash: GENESIS_HASH });
  });

  it('stays one valid chain under 100 concurrent writers', async () => {
    await Promise.all(
      Array.from({ length: 100 }, (_, i) =>
        h.db.transaction(async (tx) =>
          audit.record(
            { actorUserId: null, action: 'test.concurrent', targetType: 'x', targetId: `c${i}` },
            tx,
          ),
        ),
      ),
    );
    const report = await chain.verify(17); // small batches also exercise the paging
    expect(report.firstBreak).toBeNull();
    expect(report).toMatchObject({ ok: true, entries: 100, headSeq: 100 });
  });

  it('a rolled-back write leaves no gap', async () => {
    await write(1);
    await expect(
      h.db.transaction(async (tx) => {
        await audit.record({ actorUserId: null, action: 'x', targetType: 'x', targetId: 'x' }, tx);
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    await write(1);
    expect(await chain.verify()).toMatchObject({ ok: true, entries: 2 });
  });
});

describe('append-only', () => {
  it('rejects UPDATE, DELETE and TRUNCATE, even from the table owner', async () => {
    await write(2);
    await rejectsWith(h.db.execute(sql`UPDATE audit_logs SET action = 'forged'`), /append-only/);
    await rejectsWith(h.db.execute(sql`DELETE FROM audit_logs`), /append-only/);
    await rejectsWith(h.db.execute(sql`TRUNCATE audit_logs`), /append-only/);
    await rejectsWith(h.db.execute(sql`DELETE FROM audit_chain_head`), /append-only/);
    expect(await chain.verify()).toMatchObject({ ok: true, entries: 2 });
  });

  it('refuses metadata that looks like a secret', async () => {
    await expect(
      audit.record({
        actorUserId: null,
        action: 'x',
        targetType: 'x',
        targetId: 'x',
        metadata: { nested: { recoveryCodes: ['a'] } },
      }),
    ).rejects.toThrow(/secret/);
  });
});

describe('tamper detection (an administrator bypassing the triggers)', () => {
  it('detects an edited entry', async () => {
    await write(4);
    await tamper(sql`UPDATE audit_logs SET metadata = '{"i": 99}' WHERE seq = 2`);
    expect((await chain.verify()).firstBreak).toEqual({ seq: 2, reason: 'content_changed' });
  });

  it('detects a deleted entry', async () => {
    await write(4);
    await tamper(sql`DELETE FROM audit_logs WHERE seq = 3`);
    expect((await chain.verify()).firstBreak).toEqual({ seq: 3, reason: 'gap' });
  });

  it('detects an entry whose own hash was recomputed', async () => {
    await write(4);
    await tamper(sql`UPDATE audit_logs SET action = 'forged',
      hash = audit_entry_hash(prev_hash, audit_entry_canonical(seq, prev_hash, id, actor_user_id,
        'forged', target_type, target_id, metadata, ip, created_at)) WHERE seq = 2`);
    expect((await chain.verify()).firstBreak).toEqual({ seq: 3, reason: 'wrong_predecessor' });
  });

  it('detects deleting the newest entries (the head no longer matches)', async () => {
    await write(4);
    await tamper(sql`DELETE FROM audit_logs WHERE seq = 4`);
    expect((await chain.verify()).firstBreak).toEqual({ seq: 4, reason: 'head_mismatch' });
  });

  it('a full rewrite of the chain passes verify, but not the anchor emailed earlier', async () => {
    await write(3);
    const anchor = await chain.head();
    expect(await chain.matchesAnchor(anchor.seq, anchor.hash)).toBe(true);

    // An administrator rewrites entry 1 and recomputes every later hash and the head.
    await tamper(sql`UPDATE audit_logs SET action = 'forged' WHERE seq = 1`);
    await h.db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL session_replication_role = replica`);
      await tx.execute(sql`DO $$
        DECLARE r record; prev text := repeat('0', 64); h text;
        BEGIN
          FOR r IN SELECT * FROM audit_logs ORDER BY seq LOOP
            h := audit_entry_hash(prev, audit_entry_canonical(r.seq, prev, r.id, r.actor_user_id,
              r.action, r.target_type, r.target_id, r.metadata, r.ip, r.created_at));
            UPDATE audit_logs SET prev_hash = prev, hash = h WHERE id = r.id;
            prev := h;
          END LOOP;
          UPDATE audit_chain_head SET hash = prev WHERE id = 1;
        END $$`);
    });

    expect((await chain.verify()).ok).toBe(true); // this is the documented limit
    expect(await chain.matchesAnchor(anchor.seq, anchor.hash)).toBe(false);
  });
});

describe('least-privilege application role (scripts/db-app-role.sql)', () => {
  const role = 'efp_app_test';
  const url = new URL(TEST_ENV.DATABASE_URL);

  beforeAll(() => {
    execFileSync(
      'psql',
      [
        TEST_ENV.DATABASE_URL,
        '-q',
        '-v',
        `app_role=${role}`,
        '-v',
        'app_password=app-role-test-pw',
        '-f',
        path.resolve(__dirname, '../../../scripts/db-app-role.sql'),
      ],
      { stdio: 'pipe' },
    );
  });
  afterAll(async () => {
    const owner = new Pool({ connectionString: TEST_ENV.DATABASE_URL, max: 1 });
    await owner.query(`DROP OWNED BY ${role}`);
    await owner.query(`DROP ROLE ${role}`);
    await owner.end();
  });

  it('can append and read, and cannot change, delete, truncate or unprotect', async () => {
    const appUrl = new URL(url.toString());
    appUrl.username = role;
    appUrl.password = 'app-role-test-pw';
    const app = new Pool({ connectionString: appUrl.toString(), max: 1 });
    try {
      await app.query(
        "INSERT INTO audit_logs (action, target_type, target_id) VALUES ('app.write', 'x', '1')",
      );
      expect((await app.query('SELECT count(*)::int AS n FROM audit_logs')).rows[0].n).toBe(1);
      for (const q of [
        "UPDATE audit_logs SET action = 'forged'",
        'DELETE FROM audit_logs',
        'TRUNCATE audit_logs',
        'ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_no_update_delete',
        "UPDATE audit_chain_head SET hash = 'x'",
        'SET session_replication_role = replica',
      ]) {
        await expect(app.query(q), q).rejects.toThrow(
          /permission denied|append-only|must be owner/,
        );
      }
    } finally {
      await app.end();
    }
    expect(await chain.verify()).toMatchObject({ ok: true, entries: 1 });
  });
});
