import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  ErrorCode,
  PendingRoleChange,
  RoleGrantInput,
  RoleGrantResponse,
  StaffMember,
} from '@efp/contracts';
import { and, asc, eq, lte, sql } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { DB, Database, Tx, uniqueViolationConstraint } from '../../db/db.module';
import { PlatformRole, pendingRoleChanges, userRoles, users } from '../../db/schema';
import { RoleActor, RoleService } from '../access/role.service';
import { AuditService } from '../audit/audit.service';
import { Jobs } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';

/** Governance Model A: an admin appointment waits this long before it takes effect. */
export const ADMIN_APPOINTMENT_DELAY_MS = 24 * 60 * 60 * 1000;

/**
 * Staff appointments (O-111, Model A).
 *  - Platform reviewer: granted at once by an admin or the owner, with a reason.
 *  - Admin: only the owner appoints. The appointment is pending for 24 hours, the owner is
 *    emailed at once and can cancel; the person has no admin access until it is applied.
 *  - Applying is done by a delayed job, with an hourly sweep as a safety net. Applying twice
 *    (job and sweep, or a retried job) grants once.
 */
@Injectable()
export class GovernanceService implements OnModuleInit {
  private readonly logger = new Logger('Governance');

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly roles: RoleService,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
  ) {}

  onModuleInit(): void {
    this.jobs.register(Jobs.roleChangeApply, async ({ changeId }) => {
      const result = await this.apply(changeId);
      // Not due yet by our clock: fail so pg-boss retries later (the sweep also covers it).
      if (result === 'not_due') throw new Error(`Role change ${changeId} is not due yet`);
    });
    this.jobs.register(Jobs.roleChangeSweep, async () => {
      await this.applyDue();
    });
  }

  async requestGrant(
    actor: RoleActor,
    input: RoleGrantInput,
    ip: string | null,
  ): Promise<RoleGrantResponse> {
    this.roles.assertMayManage(actor, input.role);
    return this.db.transaction(async (tx) => {
      const [target] = await tx
        .select()
        .from(users)
        .where(eq(users.username, input.username))
        .limit(1);
      if (!target) throw AppError.notFound(`No user named ${input.username}`);
      if (target.id === actor.userId) {
        throw new AppError(400, ErrorCode.CANNOT_TARGET_SELF, 'You cannot appoint yourself');
      }
      if (target.status !== 'active' || !target.emailVerifiedAt) {
        throw AppError.validation({ username: ['staff_requires_verified_active_account'] });
      }
      const held = await tx
        .select()
        .from(userRoles)
        .where(and(eq(userRoles.userId, target.id), eq(userRoles.role, input.role)));
      if (held.length)
        throw new AppError(
          409,
          ErrorCode.ROLE_ALREADY_HELD,
          `${target.username} already holds this role`,
        );

      if (input.role === 'moderator') {
        await this.roles.grant(target.username, 'moderator', actor.userId, {
          reason: input.reason,
          source: 'api',
          tx,
        });
        await this.roles.notifyOwner(
          {
            type: 'role_granted',
            targetUsername: target.username,
            role: 'moderator',
            byUsername: actor.username,
            reason: input.reason,
          },
          tx,
        );
        return { status: 'applied' as const };
      }

      const now = this.clock.now();
      const effectiveAt = new Date(now.getTime() + ADMIN_APPOINTMENT_DELAY_MS);
      let change: typeof pendingRoleChanges.$inferSelect;
      try {
        [change] = (await tx
          .insert(pendingRoleChanges)
          .values({
            targetUserId: target.id,
            role: 'admin',
            requestedBy: actor.userId!,
            reason: input.reason,
            createdAt: now,
            effectiveAt,
          })
          .returning()) as [typeof pendingRoleChanges.$inferSelect];
      } catch (err) {
        if (uniqueViolationConstraint(err) === 'uq_pending_role_change_open') {
          throw new AppError(
            409,
            ErrorCode.ROLE_CHANGE_PENDING,
            'An appointment is already pending',
          );
        }
        throw err;
      }
      await this.jobs.enqueue(
        Jobs.roleChangeApply,
        { changeId: change.id },
        { tx, startAfter: effectiveAt },
      );
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'role.appointment_requested',
          targetType: 'user',
          targetId: target.id,
          metadata: {
            role: 'admin',
            reason: input.reason,
            changeId: change.id,
            effectiveAt: effectiveAt.toISOString(),
          },
          ip,
        },
        tx,
      );
      await this.roles.notifyOwner(
        {
          type: 'admin_appointment_requested',
          targetUsername: target.username,
          effectiveAt: effectiveAt.toISOString(),
          reason: input.reason,
        },
        tx,
      );
      return { status: 'pending' as const, change: toDto(change, target.username, actor.username) };
    });
  }

  async cancel(
    actor: RoleActor,
    changeId: string,
    reason: string,
    ip: string | null,
  ): Promise<void> {
    this.roles.assertMayManage(actor, 'admin');
    await this.db.transaction(async (tx) => {
      const change = await this.lock(changeId, tx);
      if (!change) throw AppError.notFound();
      if (change.status !== 'pending') {
        throw new AppError(
          409,
          ErrorCode.ROLE_CHANGE_NOT_PENDING,
          'This appointment is no longer pending',
        );
      }
      await tx
        .update(pendingRoleChanges)
        .set({
          status: 'cancelled',
          decidedAt: this.clock.now(),
          decidedBy: actor.userId,
          cancelReason: reason,
        })
        .where(eq(pendingRoleChanges.id, changeId));
      const target = await this.username(change.targetUserId, tx);
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'role.appointment_cancelled',
          targetType: 'user',
          targetId: change.targetUserId,
          metadata: { role: change.role, reason, changeId },
          ip,
        },
        tx,
      );
      await this.roles.notifyOwner(
        { type: 'admin_appointment_cancelled', targetUsername: target, reason },
        tx,
      );
    });
  }

  /**
   * Applies one pending change if it is due. Idempotent: a change already applied or
   * cancelled is left alone. Returns what happened.
   */
  async apply(changeId: string): Promise<'applied' | 'not_due' | 'skipped'> {
    return this.db.transaction(async (tx) => {
      const change = await this.lock(changeId, tx);
      if (!change || change.status !== 'pending') return 'skipped';
      const now = this.clock.now();
      if (now < change.effectiveAt) return 'not_due';

      const [target] = await tx.select().from(users).where(eq(users.id, change.targetUserId));
      if (!target || target.status !== 'active') {
        await tx
          .update(pendingRoleChanges)
          .set({ status: 'cancelled', decidedAt: now, cancelReason: 'Account no longer active' })
          .where(eq(pendingRoleChanges.id, changeId));
        return 'skipped';
      }
      await this.roles.grant(target.username, change.role, change.requestedBy, {
        reason: change.reason,
        source: 'governance',
        tx,
      });
      await tx
        .update(pendingRoleChanges)
        .set({ status: 'applied', decidedAt: now })
        .where(eq(pendingRoleChanges.id, changeId));
      await this.audit.record(
        {
          actorUserId: null,
          action: 'role.appointment_applied',
          targetType: 'user',
          targetId: target.id,
          metadata: { role: change.role, changeId },
        },
        tx,
      );
      await this.roles.notifyOwner(
        { type: 'admin_appointment_activated', targetUsername: target.username },
        tx,
      );
      await this.jobs.enqueue(
        Jobs.email,
        { kind: 'security_notice', userId: target.id, notice: { type: 'you_are_now_admin' } },
        { tx },
      );
      return 'applied';
    });
  }

  /** The hourly safety net: applies every due change. */
  async applyDue(): Promise<number> {
    const due = await this.db
      .select({ id: pendingRoleChanges.id })
      .from(pendingRoleChanges)
      .where(
        and(
          eq(pendingRoleChanges.status, 'pending'),
          lte(pendingRoleChanges.effectiveAt, this.clock.now()),
        ),
      );
    let applied = 0;
    for (const { id } of due) {
      if ((await this.apply(id)) === 'applied') applied += 1;
    }
    if (applied) this.logger.log(`Applied ${applied} due role change(s)`);
    return applied;
  }

  async staff(): Promise<{ staff: StaffMember[]; pending: PendingRoleChange[] }> {
    const staffRows = await this.db.execute<{
      user_id: string;
      username: string;
      roles: PlatformRole[];
      mfa_enabled: boolean;
    }>(sql`
      SELECT u.id AS user_id, u.username, array_agg(r.role ORDER BY r.role) AS roles,
        EXISTS (SELECT 1 FROM user_mfa m WHERE m.user_id = u.id AND m.confirmed_at IS NOT NULL) AS mfa_enabled
      FROM user_roles r JOIN users u ON u.id = r.user_id
      GROUP BY u.id, u.username ORDER BY u.username`);
    const pendingRows = await this.db.execute<{
      id: string;
      username: string;
      role: 'admin';
      requested_by: string;
      reason: string;
      created_at: Date;
      effective_at: Date;
    }>(sql`
      SELECT p.id, t.username, p.role, q.username AS requested_by, p.reason, p.created_at, p.effective_at
      FROM pending_role_changes p
      JOIN users t ON t.id = p.target_user_id
      JOIN users q ON q.id = p.requested_by
      WHERE p.status = 'pending' ORDER BY p.effective_at`);
    return {
      staff: staffRows.rows.map((r) => ({
        userId: r.user_id,
        username: r.username,
        roles: r.roles,
        mfaEnabled: r.mfa_enabled,
      })),
      pending: pendingRows.rows.map((r) => ({
        id: r.id,
        username: r.username,
        role: r.role,
        requestedBy: r.requested_by,
        reason: r.reason,
        createdAt: new Date(r.created_at).toISOString(),
        effectiveAt: new Date(r.effective_at).toISOString(),
      })),
    };
  }

  private async lock(changeId: string, tx: Tx) {
    if (!/^[0-9a-f-]{36}$/i.test(changeId)) return undefined;
    const [row] = await tx
      .select()
      .from(pendingRoleChanges)
      .where(eq(pendingRoleChanges.id, changeId))
      .orderBy(asc(pendingRoleChanges.createdAt))
      .for('update');
    return row;
  }

  private async username(userId: string, tx: Tx): Promise<string> {
    const [u] = await tx
      .select({ username: users.username })
      .from(users)
      .where(eq(users.id, userId));
    return u?.username ?? 'unknown';
  }
}

function toDto(
  c: typeof pendingRoleChanges.$inferSelect,
  username: string,
  requestedBy: string,
): PendingRoleChange {
  return {
    id: c.id,
    username,
    role: c.role,
    requestedBy,
    reason: c.reason,
    createdAt: c.createdAt.toISOString(),
    effectiveAt: c.effectiveAt.toISOString(),
  };
}
