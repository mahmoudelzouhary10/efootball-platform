import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { APP_CONFIG, AppConfig } from '../../config/env';
import { DB, Database } from '../../db/db.module';
import { auditChainHead, userRoles } from '../../db/schema';
import { Jobs } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';

export const GENESIS_HASH = '0'.repeat(64);

export interface ChainBreak {
  seq: number;
  reason: 'gap' | 'wrong_predecessor' | 'content_changed' | 'head_mismatch';
}

export interface ChainReport {
  ok: boolean;
  entries: number;
  headSeq: number;
  headHash: string;
  firstBreak: ChainBreak | null;
}

interface ChainRow extends Record<string, unknown> {
  seq: string;
  prev_hash: string;
  hash: string;
  canonical_fields: string[];
}

/**
 * Verifies and anchors the audit hash chain.
 *
 * verify() rebuilds every row's hash in Node from the row's fields. It deliberately does not
 * call the database's audit_entry_hash(), so a replaced database function cannot make a
 * tampered chain look valid. It does rely on Postgres rendering jsonb and timestamps
 * deterministically, which it does.
 */
@Injectable()
export class AuditChainService implements OnModuleInit {
  private readonly logger = new Logger('AuditChain');

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly clock: Clock,
    private readonly jobs: JobsService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.jobs.register(Jobs.auditAnchor, () => this.sendAnchor());
    await this.warnIfPrivilegedConnection();
  }

  async head(): Promise<{ seq: number; hash: string }> {
    const [row] = await this.db.select().from(auditChainHead).where(eq(auditChainHead.id, 1));
    if (!row) throw new Error('audit chain head is missing');
    return { seq: row.seq, hash: row.hash };
  }

  async verify(batchSize = 1000): Promise<ChainReport> {
    let expectedSeq = 1;
    let prev = GENESIS_HASH;
    let entries = 0;
    for (;;) {
      const res = await this.db.execute<ChainRow>(sql`
        SELECT seq::text AS seq, prev_hash, hash,
          ARRAY[seq::text, prev_hash, id::text, coalesce(actor_user_id::text, ''), action,
                target_type, target_id, coalesce(metadata::text, ''), coalesce(ip, ''),
                to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')]
            AS canonical_fields
        FROM audit_logs WHERE audit_logs.seq >= ${expectedSeq} ORDER BY audit_logs.seq LIMIT ${batchSize}`);
      if (res.rows.length === 0) break;
      for (const row of res.rows) {
        const seq = Number(row.seq);
        if (seq !== expectedSeq)
          return this.report(false, entries, { seq: expectedSeq, reason: 'gap' });
        if (row.prev_hash !== prev)
          return this.report(false, entries, { seq, reason: 'wrong_predecessor' });
        const recomputed = entryHash(prev, row.canonical_fields.join('\x1f'));
        if (recomputed !== row.hash)
          return this.report(false, entries, { seq, reason: 'content_changed' });
        prev = row.hash;
        expectedSeq += 1;
        entries += 1;
      }
    }
    const head = await this.head();
    if (head.seq !== entries || head.hash !== prev) {
      return this.report(false, entries, { seq: head.seq, reason: 'head_mismatch' });
    }
    return this.report(true, entries, null);
  }

  /** Checks that an anchor recorded earlier (seq + hash, e.g. from an email) still matches. */
  async matchesAnchor(seq: number, hash: string): Promise<boolean> {
    if (seq === 0) return hash === GENESIS_HASH;
    const res = await this.db.execute<{ hash: string }>(
      sql`SELECT hash FROM audit_logs WHERE seq = ${seq}`,
    );
    return res.rows[0]?.hash === hash;
  }

  /** The daily anchor: the chain head, emailed to the owner, outside the database. */
  async sendAnchor(): Promise<void> {
    const [owner] = await this.db
      .select({ userId: userRoles.userId })
      .from(userRoles)
      // The owner role arrives with migration 0004; until then no row matches.
      .where(sql`${userRoles.role} = 'owner'`);
    if (!owner) {
      this.logger.warn('No owner yet: audit anchor not sent');
      return;
    }
    const head = await this.head();
    await this.jobs.enqueue(Jobs.email, {
      kind: 'security_notice',
      userId: owner.userId,
      notice: {
        type: 'audit_anchor',
        date: this.clock.now().toISOString().slice(0, 10),
        seq: head.seq,
        hash: head.hash,
      },
    });
  }

  /**
   * The append-only triggers stop the application, but a superuser or the table owner can
   * disable triggers. In production the API must connect as a least-privilege role
   * (scripts/db-app-role.sql); warn loudly when it does not.
   */
  private async warnIfPrivilegedConnection(): Promise<void> {
    if (this.cfg.NODE_ENV !== 'production') return;
    const res = await this.db.execute<{ superuser: boolean; owns_audit: boolean }>(sql`
      SELECT r.rolsuper AS superuser,
        (SELECT tableowner = current_user FROM pg_tables WHERE tablename = 'audit_logs' AND schemaname = 'public') AS owns_audit
      FROM pg_roles r WHERE r.rolname = current_user`);
    const row = res.rows[0];
    if (row?.superuser || row?.owns_audit) {
      this.logger.warn(
        'The API database role can disable the audit triggers (superuser or table owner). Use the least-privilege role from scripts/db-app-role.sql.',
      );
    }
  }

  private async report(
    ok: boolean,
    entries: number,
    firstBreak: ChainBreak | null,
  ): Promise<ChainReport> {
    const head = await this.head();
    return { ok, entries, headSeq: head.seq, headHash: head.hash, firstBreak };
  }
}

export function entryHash(prev: string, canonical: string): string {
  return createHash('sha256').update(`${prev}\x1e${canonical}`, 'utf8').digest('hex');
}
