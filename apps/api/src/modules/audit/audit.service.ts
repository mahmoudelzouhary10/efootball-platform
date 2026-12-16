import { Inject, Injectable } from '@nestjs/common';
import { desc, lt } from 'drizzle-orm';
import { isSensitiveKey } from '../../common/logging/redact';
import { DB, Database, DbExecutor } from '../../db/db.module';
import { auditLogs } from '../../db/schema';

export interface AuditEntry {
  actorUserId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

export interface AuditPage {
  items: (typeof auditLogs.$inferSelect)[];
  nextCursor: string | null;
}

/**
 * Append-only, hash-chained audit trail (the chain is built by a database trigger).
 * Pass the open transaction so the entry commits or rolls back with the change it describes.
 * Metadata must never hold a secret; `record` refuses keys that look like one.
 */
@Injectable()
export class AuditService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async record(entry: AuditEntry, executor: DbExecutor = this.db): Promise<void> {
    if (entry.metadata) assertNoSecretKeys(entry.metadata);
    await executor.insert(auditLogs).values({
      actorUserId: entry.actorUserId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      metadata: entry.metadata ?? null,
      ip: entry.ip ?? null,
    });
  }

  /** Newest first, keyset pagination on the chain position (`seq`), which is unique and ordered. */
  async list(limit: number, cursor?: string): Promise<AuditPage> {
    const before = cursor ? decodeCursor(cursor) : null;
    const rows = await this.db
      .select()
      .from(auditLogs)
      .where(before !== null ? lt(auditLogs.seq, before) : undefined)
      .orderBy(desc(auditLogs.seq))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page,
      nextCursor: rows.length > limit && last?.seq ? encodeCursor(last.seq) : null,
    };
  }
}

function encodeCursor(seq: number): string {
  return Buffer.from(`seq:${seq}`).toString('base64url');
}

/** Returns null for malformed cursors (treated as "first page"). */
function decodeCursor(cursor: string): number | null {
  const m = /^seq:(\d{1,15})$/.exec(Buffer.from(cursor, 'base64url').toString());
  return m ? Number(m[1]) : null;
}

function assertNoSecretKeys(value: unknown, path = 'metadata'): void {
  if (value === null || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (isSensitiveKey(k))
      throw new Error(`Refusing to write a secret to the audit log: ${path}.${k}`);
    assertNoSecretKeys(v, `${path}.${k}`);
  }
}
