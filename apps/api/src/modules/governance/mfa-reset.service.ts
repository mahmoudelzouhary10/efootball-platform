import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import {
  ErrorCode,
  MfaResetItem,
  MfaResetRequestInput,
  MyMfaResetResponse,
  PlatformRoleName,
} from '@efp/contracts';
import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import type { RequestMeta } from '../../common/http/request-meta';
import { RateLimiter } from '../../common/rate-limit/rate-limiter.service';
import { APP_CONFIG, AppConfig } from '../../config/env';
import { DB, Database, DbExecutor, Tx, uniqueViolationConstraint } from '../../db/db.module';
import { mfaResetRequests, PlatformRole, userRoles, users } from '../../db/schema';
import { permissionsFor, Permission } from '../access/permissions';
import { RoleService } from '../access/role.service';
import { AuditService } from '../audit/audit.service';
import { AuthTokenService } from '../identity/auth-token.service';
import { MFA_RESET_CONFIRM_TTL_MS, RateLimits } from '../identity/identity.constants';
import type { AuthContext } from '../identity/session.service';
import { SessionService } from '../identity/session.service';
import { Jobs, SecurityNotice } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
import { MfaService } from '../mfa/mfa.service';

type Row = typeof mfaResetRequests.$inferSelect;

/** A request still waiting for a pending-review decision is dropped after this long. */
export const MFA_RESET_REVIEW_TTL_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Human-reviewed two-step resets (P02-01, O-120) for someone who lost both the authenticator
 * and the recovery codes.
 *
 * Why this can't be used to take over an account:
 *  - only the account holder can open a request, right after a correct password (the sign-in
 *    challenge), and it counts only after the account's email confirms it;
 *  - nobody decides their own request; players are decided by an admin or the owner, staff only
 *    by the owner, and the owner's own case is the CLI break-glass (`owner:recover`) only;
 *  - every decision needs step-up and a written reason, and the owner is emailed for every
 *    approval;
 *  - an approved reset waits a cancellation window, while the account's email holds a cancel
 *    link and any signed-in session can cancel it;
 *  - the reset removes factors, sessions, open challenges and staff roles; roles come back only
 *    through a normal appointment, which needs two-step verification again.
 * Stated limit: an attacker with both the password and the email inbox can pass the first two
 * checks; the reviewer, the owner's notice and the window are the defence.
 */
@Injectable()
export class MfaResetService implements OnModuleInit {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly clock: Clock,
    private readonly rateLimiter: RateLimiter,
    private readonly tokens: AuthTokenService,
    private readonly sessions: SessionService,
    private readonly mfa: MfaService,
    private readonly roles: RoleService,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
  ) {}

  onModuleInit(): void {
    this.jobs.register(Jobs.mfaResetExecute, async ({ requestId }) => {
      const result = await this.execute(requestId);
      if (result === 'not_due') throw new Error(`MFA reset ${requestId} is not due yet`);
    });
    this.jobs.register(Jobs.mfaResetSweep, async () => {
      await this.sweep();
    });
  }

  private get windowMs(): number {
    return this.cfg.MFA_RESET_WINDOW_HOURS * 60 * 60 * 1000;
  }

  /** From the code step of a sign-in. The challenge stays valid: the phone may turn up. */
  async request(input: MfaResetRequestInput, meta: RequestMeta): Promise<void> {
    await this.rateLimiter.consume(RateLimits.mfaResetByIp, meta.ip ?? 'unknown');
    const userId = await this.tokens.peek(input.challengeToken, 'mfa_challenge');
    if (!userId) {
      throw new AppError(
        401,
        ErrorCode.TOKEN_INVALID,
        'Sign-in expired, enter your password again',
      );
    }
    await this.rateLimiter.consume(RateLimits.mfaResetByUser, userId);
    await this.db.transaction(async (tx) => {
      try {
        const [row] = await tx
          .insert(mfaResetRequests)
          .values({ userId, statement: input.statement, createdAt: this.clock.now() })
          .returning({ id: mfaResetRequests.id });
        await this.audit.record(
          {
            actorUserId: userId,
            action: 'mfa.reset_requested',
            targetType: 'user',
            targetId: userId,
            metadata: { requestId: row!.id },
            ip: meta.ip,
          },
          tx,
        );
      } catch (err) {
        if (uniqueViolationConstraint(err) === 'uq_mfa_reset_open') {
          throw new AppError(409, ErrorCode.MFA_RESET_EXISTS, 'A reset request is already open');
        }
        throw err;
      }
      await this.jobs.enqueue(Jobs.email, { kind: 'mfa_reset_confirm', userId }, { tx });
    });
  }

  /** The email link. Moves the request to the review queue. */
  async confirmEmail(token: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const userId = await this.tokens.consume(token, 'mfa_reset_confirm', tx);
      if (!userId)
        throw new AppError(400, ErrorCode.TOKEN_INVALID, 'This link is invalid or expired');
      const now = this.clock.now();
      const [row] = await tx
        .update(mfaResetRequests)
        .set({ status: 'pending_review', emailConfirmedAt: now })
        .where(
          and(eq(mfaResetRequests.userId, userId), eq(mfaResetRequests.status, 'awaiting_email')),
        )
        .returning();
      if (!row)
        throw new AppError(409, ErrorCode.MFA_RESET_NOT_OPEN, 'There is no request to confirm');
      await this.audit.record(
        {
          actorUserId: userId,
          action: 'mfa.reset_email_confirmed',
          targetType: 'user',
          targetId: userId,
          metadata: { requestId: row.id },
        },
        tx,
      );
      const roles = await this.staffRoles(userId, tx);
      if (roles.length) {
        const [user] = await tx.select().from(users).where(eq(users.id, userId));
        await this.roles.notifyOwner(
          { type: 'mfa_reset_staff_request', targetUsername: user!.username },
          tx,
        );
      }
    });
  }

  async list(): Promise<MfaResetItem[]> {
    const rows = await this.db
      .select()
      .from(mfaResetRequests)
      .orderBy(desc(mfaResetRequests.createdAt))
      .limit(200);
    return this.toItems(rows);
  }

  async mine(userId: string): Promise<MyMfaResetResponse> {
    const [row] = await this.db
      .select()
      .from(mfaResetRequests)
      .where(
        and(
          eq(mfaResetRequests.userId, userId),
          inArray(mfaResetRequests.status, ['awaiting_email', 'pending_review', 'approved']),
        ),
      );
    return {
      request: row
        ? {
            id: row.id,
            status: row.status,
            createdAt: row.createdAt.toISOString(),
            executesAt: row.executesAt?.toISOString() ?? null,
          }
        : null,
    };
  }

  async approve(actor: AuthContext, id: string, reason: string, ip: string | null): Promise<void> {
    await this.db.transaction(async (tx) => {
      const { row, target, targetRoles } = await this.lockForDecision(actor, id, tx);
      const now = this.clock.now();
      const executesAt = new Date(now.getTime() + this.windowMs);
      await tx
        .update(mfaResetRequests)
        .set({
          status: 'approved',
          decidedBy: actor.userId,
          decidedAt: now,
          decisionReason: reason,
          executesAt,
        })
        .where(eq(mfaResetRequests.id, row.id));
      await this.jobs.enqueue(
        Jobs.mfaResetExecute,
        { requestId: row.id },
        { tx, startAfter: executesAt },
      );
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'mfa.reset_approved',
          targetType: 'user',
          targetId: target.id,
          metadata: {
            requestId: row.id,
            reason,
            executesAt: executesAt.toISOString(),
            staffRoles: targetRoles,
          },
          ip,
        },
        tx,
      );
      await this.jobs.enqueue(
        Jobs.email,
        { kind: 'mfa_reset_cancel_link', userId: target.id, executesAt: executesAt.toISOString() },
        { tx },
      );
      await this.roles.notifyOwner(
        {
          type: 'mfa_reset_approved_owner',
          targetUsername: target.username,
          byUsername: actor.username,
          reason,
          executesAt: executesAt.toISOString(),
          isStaff: targetRoles.length > 0,
        },
        tx,
      );
    });
  }

  async reject(actor: AuthContext, id: string, reason: string, ip: string | null): Promise<void> {
    await this.db.transaction(async (tx) => {
      const { row, target } = await this.lockForDecision(actor, id, tx);
      const now = this.clock.now();
      await tx
        .update(mfaResetRequests)
        .set({
          status: 'rejected',
          decidedBy: actor.userId,
          decidedAt: now,
          decisionReason: reason,
        })
        .where(eq(mfaResetRequests.id, row.id));
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'mfa.reset_rejected',
          targetType: 'user',
          targetId: target.id,
          metadata: { requestId: row.id, reason },
          ip,
        },
        tx,
      );
      await this.notify(target.id, { type: 'mfa_reset_rejected', reason }, tx);
    });
  }

  /** The cancel link from the approval email. */
  async cancelByToken(token: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const userId = await this.tokens.consume(token, 'mfa_reset_cancel', tx);
      if (!userId)
        throw new AppError(400, ErrorCode.TOKEN_INVALID, 'This link is invalid or expired');
      await this.cancelOpen(userId, 'email_link', tx);
    });
  }

  /** From any session of the account: whoever is signed in can stop a reset they didn't ask for. */
  async cancelBySession(auth: AuthContext): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.cancelOpen(auth.userId, 'session', tx);
    });
  }

  /**
   * Performs an approved reset once its window is over. Idempotent: anything not approved is
   * skipped, so the delayed job and the hourly sweep can both run it.
   */
  async execute(requestId: string): Promise<'done' | 'not_due' | 'skipped'> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(mfaResetRequests)
        .where(eq(mfaResetRequests.id, requestId))
        .for('update');
      if (!row || row.status !== 'approved') return 'skipped';
      const now = this.clock.now();
      if (!row.executesAt || now < row.executesAt) return 'not_due';

      // Never the owner: the owner's recovery is the CLI break-glass. Re-checked at execution.
      const removedRoles = await this.staffRoles(row.userId, tx);
      if (removedRoles.includes('owner')) {
        await tx
          .update(mfaResetRequests)
          .set({ status: 'cancelled', cancelledAt: now })
          .where(eq(mfaResetRequests.id, row.id));
        return 'skipped';
      }
      await this.mfa.removeFactors(row.userId, tx);
      await this.sessions.revokeAllForUser(row.userId, undefined, tx);
      await this.tokens.invalidateAll(row.userId, 'mfa_challenge', tx);
      await this.tokens.invalidateAll(row.userId, 'mfa_reset_cancel', tx);
      if (removedRoles.length) {
        await tx.delete(userRoles).where(eq(userRoles.userId, row.userId));
      }
      await tx
        .update(mfaResetRequests)
        .set({ status: 'completed', completedAt: now, removedRoles })
        .where(eq(mfaResetRequests.id, row.id));
      await this.audit.record(
        {
          actorUserId: null,
          action: 'mfa.reset_completed',
          targetType: 'user',
          targetId: row.userId,
          metadata: { requestId: row.id, removedRoles, approvedBy: row.decidedBy },
        },
        tx,
      );
      await this.notify(row.userId, { type: 'mfa_reset_completed', removedRoles }, tx);
      return 'done';
    });
  }

  /** Hourly: runs due resets and expires requests nobody confirmed or decided. */
  async sweep(): Promise<{ executed: number; expired: number }> {
    const now = this.clock.now();
    const due = await this.db
      .select({ id: mfaResetRequests.id })
      .from(mfaResetRequests)
      .where(and(eq(mfaResetRequests.status, 'approved'), lte(mfaResetRequests.executesAt, now)));
    let executed = 0;
    for (const { id } of due) if ((await this.execute(id)) === 'done') executed++;

    const expired = await this.db
      .update(mfaResetRequests)
      .set({ status: 'expired', cancelledAt: now })
      .where(
        sql`(${mfaResetRequests.status} = 'awaiting_email' AND ${mfaResetRequests.createdAt} <= ${new Date(now.getTime() - MFA_RESET_CONFIRM_TTL_MS)})
         OR (${mfaResetRequests.status} = 'pending_review' AND ${mfaResetRequests.createdAt} <= ${new Date(now.getTime() - MFA_RESET_REVIEW_TTL_MS)})`,
      )
      .returning({ id: mfaResetRequests.id });
    return { executed, expired: expired.length };
  }

  // ── internals ──────────────────────────────────────────────────────────────

  private async lockForDecision(actor: AuthContext, id: string, tx: Tx) {
    const [row] = await tx
      .select()
      .from(mfaResetRequests)
      .where(eq(mfaResetRequests.id, id))
      .for('update');
    if (!row) throw AppError.notFound('No such request');
    if (row.userId === actor.userId) {
      throw new AppError(400, ErrorCode.CANNOT_TARGET_SELF, 'You cannot decide your own request');
    }
    if (row.status !== 'pending_review') {
      throw new AppError(
        409,
        ErrorCode.MFA_RESET_NOT_OPEN,
        'This request is not waiting for review',
      );
    }
    const [target] = await tx.select().from(users).where(eq(users.id, row.userId));
    if (!target) throw AppError.notFound('No such account');
    const targetRoles = await this.staffRoles(target.id, tx);
    if (targetRoles.includes('owner')) {
      throw AppError.forbidden('The owner recovers with the server break-glass procedure only');
    }
    // Staff: only the owner decides (holds the owner-only permission).
    if (targetRoles.length && !permissionsFor(actor.roles).has(Permission.ADMIN_ROLE_MANAGE)) {
      throw AppError.forbidden('Only the owner can decide a reset for a staff account');
    }
    return { row, target, targetRoles };
  }

  private async cancelOpen(userId: string, via: 'email_link' | 'session', tx: Tx): Promise<void> {
    const now = this.clock.now();
    const [row] = await tx
      .update(mfaResetRequests)
      .set({ status: 'cancelled', cancelledAt: now })
      .where(
        and(
          eq(mfaResetRequests.userId, userId),
          inArray(mfaResetRequests.status, ['awaiting_email', 'pending_review', 'approved']),
        ),
      )
      .returning({ id: mfaResetRequests.id });
    if (!row)
      throw new AppError(409, ErrorCode.MFA_RESET_NOT_OPEN, 'There is no open reset request');
    await this.tokens.invalidateAll(userId, 'mfa_reset_cancel', tx);
    await this.tokens.invalidateAll(userId, 'mfa_reset_confirm', tx);
    await this.audit.record(
      {
        actorUserId: userId,
        action: 'mfa.reset_cancelled',
        targetType: 'user',
        targetId: userId,
        metadata: { requestId: row.id, via },
      },
      tx,
    );
    await this.notify(userId, { type: 'mfa_reset_cancelled' }, tx);
  }

  private async staffRoles(userId: string, executor: DbExecutor): Promise<PlatformRole[]> {
    const rows = await this.roles.rolesOf([userId], executor);
    return rows.map((r) => r.role);
  }

  private async notify(userId: string, notice: SecurityNotice, tx: Tx): Promise<void> {
    await this.jobs.enqueue(Jobs.email, { kind: 'security_notice', userId, notice }, { tx });
  }

  private async toItems(rows: Row[]): Promise<MfaResetItem[]> {
    if (!rows.length) return [];
    const ids = [
      ...new Set(rows.flatMap((r) => [r.userId, r.decidedBy].filter(Boolean) as string[])),
    ];
    const people = await this.db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(inArray(users.id, ids));
    const name = new Map(people.map((p) => [p.id, p.username]));
    const roleRows = await this.roles.rolesOf([...new Set(rows.map((r) => r.userId))]);
    return rows.map((r) => {
      const roles = roleRows
        .filter((x) => x.userId === r.userId)
        .map((x) => x.role as PlatformRoleName);
      return {
        id: r.id,
        username: name.get(r.userId) ?? 'unknown',
        isStaff: roles.length > 0,
        roles,
        status: r.status,
        statement: r.statement,
        createdAt: r.createdAt.toISOString(),
        emailConfirmedAt: r.emailConfirmedAt?.toISOString() ?? null,
        decidedBy: r.decidedBy ? (name.get(r.decidedBy) ?? null) : null,
        decisionReason: r.decisionReason,
        executesAt: r.executesAt?.toISOString() ?? null,
      };
    });
  }
}
