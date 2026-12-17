import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditChainService } from '../src/modules/audit/audit-chain.service';
import * as schema from '../src/db/schema';
import { TEST_ENV } from './env';

/**
 * Migrations against a database that already holds Phase 2 data: every new migration must
 * keep existing rows and leave a valid audit chain. (The clean-database path is covered by
 * the global setup, which builds the test database from zero.)
 */
const MIGRATIONS = path.resolve(__dirname, '../drizzle');
const DB_NAME = 'efp_migration_test';
const url = new URL(TEST_ENV.DATABASE_URL);
url.pathname = `/${DB_NAME}`;
let pool: Pool;
let tmp: string;

/** A copy of the migrations folder holding only the first `count` migrations. */
function migrationsUpTo(count: number): string {
  const dir = mkdtempSync(path.join(tmp, 'm-'));
  cpSync(MIGRATIONS, dir, { recursive: true });
  const journalPath = path.join(dir, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
  journal.entries = journal.entries.slice(0, count);
  writeFileSync(journalPath, JSON.stringify(journal));
  return dir;
}

beforeAll(async () => {
  tmp = mkdtempSync(path.join(tmpdir(), 'efp-mig-'));
  const admin = new Pool({ connectionString: TEST_ENV.DATABASE_URL, max: 1 });
  await admin.query(`DROP DATABASE IF EXISTS ${DB_NAME}`);
  await admin.query(`CREATE DATABASE ${DB_NAME}`);
  await admin.end();
  pool = new Pool({ connectionString: url.toString(), max: 2 });
});
afterAll(async () => {
  await pool.end();
  const admin = new Pool({ connectionString: TEST_ENV.DATABASE_URL, max: 1 });
  await admin.query(`DROP DATABASE IF EXISTS ${DB_NAME}`);
  await admin.end();
  rmSync(tmp, { recursive: true, force: true });
});

describe('upgrading a database with existing Phase 2 data', () => {
  it('keeps every row and chains the existing audit entries', async () => {
    const db = drizzle(pool, { schema });
    // 1. The schema as shipped at the end of Phase 2 (migrations 0000 and 0001).
    await migrate(db, { migrationsFolder: migrationsUpTo(2) });

    // 2. Data as Phase 2 would have written it, including an Arabic clan name.
    const u = await pool.query(
      `INSERT INTO users (email, username, password_hash) VALUES
        ('a@example.com', 'alpha', 'h'), ('b@example.com', 'beta', 'h') RETURNING id`,
    );
    const [alpha, beta] = u.rows.map((r) => r.id as string);
    await pool.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin')`, [alpha]);
    await pool.query(
      `INSERT INTO player_profiles (user_id, game_id, game_id_normalized, display_name, country_code)
       VALUES ($1, 'GID-1', 'GID1', 'محمد Mo', 'EG')`,
      [beta],
    );
    for (let i = 0; i < 6; i++) {
      await pool.query(
        `INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, metadata, created_at)
         VALUES ($1, 'phase2.event', 'user', $2, $3, now() - ($4 || ' minutes')::interval)`,
        [i % 2 ? alpha : null, beta, JSON.stringify({ i, name: 'نادي' }), String(10 - i)],
      );
    }
    const before = (
      await pool.query('SELECT id, action, metadata FROM audit_logs ORDER BY created_at, id')
    ).rows;

    // 3. Upgrade to the current schema.
    await migrate(db, { migrationsFolder: MIGRATIONS });

    // Data preserved.
    expect((await pool.query('SELECT count(*)::int AS n FROM users')).rows[0].n).toBe(2);
    expect(
      (await pool.query('SELECT display_name FROM player_profiles')).rows[0].display_name,
    ).toBe('محمد Mo');
    const after = (
      await pool.query('SELECT id, action, metadata, seq FROM audit_logs ORDER BY seq')
    ).rows;
    expect(after.map((r) => r.id)).toEqual(before.map((r) => r.id)); // oldest first
    expect(after.map((r) => r.metadata)).toEqual(before.map((r) => r.metadata));

    // P02-04 backfill: one current identity per profile, unverified, with its first event.
    const ids = (
      await pool.query(
        'SELECT game_id, status, superseded_at, (SELECT count(*)::int FROM game_identity_events e WHERE e.identity_id = i.id) AS events FROM game_identities i',
      )
    ).rows;
    expect(ids).toEqual([
      { game_id: 'GID-1', status: 'unverified', superseded_at: null, events: 1 },
    ]);

    // The backfilled chain verifies, and new writes continue it.
    const chain = new AuditChainService(db as never, null as never, null as never, null as never);
    expect(await chain.verify()).toMatchObject({ ok: true, entries: 6, headSeq: 6 });
    await pool.query(
      `INSERT INTO audit_logs (action, target_type, target_id) VALUES ('after.upgrade', 'x', '1')`,
    );
    expect(await chain.verify()).toMatchObject({ ok: true, entries: 7 });
  });

  it('is a no-op when run again', async () => {
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS });
    const chain = new AuditChainService(db as never, null as never, null as never, null as never);
    expect(await chain.verify()).toMatchObject({ ok: true, entries: 7 });
  });
});
