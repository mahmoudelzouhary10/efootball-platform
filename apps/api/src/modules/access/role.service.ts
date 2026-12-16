import { Inject, Injectable } from '@nestjs/common';
import { ErrorCode } from '@efp/contracts';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { AppError } from '../../common/errors/app-error';
import { DB, Database, DbExecutor, Tx, uniqueViolationConstraint } from '../../db/db.module';
import { PlatformRole, userRoles, users } from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import { Jobs, SecurityNotice } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
import { Permission, permissionsFor } from './permissions';

/** Who is acting: an authenticated user, or the server CLI (null user). */
export interface RoleActor {
  userId: string | null;
  username: string;
  roles: readonly PlatformRole[];
  ip?: string | null;
}

export const SERVER_CLI: RoleActor = { userId: null, username: 'server CLI', roles: [] };

/**
 * Platform roles. Rules (governance Model A, O-111 and O-8):
 *  - Exactly one owner, created by `owner:bootstrap` on the server. The API can neither grant
 *    nor revoke `owner`.
 *  - Only the owner appoints or removes admins. An admin appointment waits 24 hours
 *    (GovernanceService); removing a role takes effect at once.
 *  - Admins and the owner grant and revoke the platform reviewer role (`moderator`).
 *  - Every change carries a reason, is audited, and is notified to the owner.
 */
@Injectable()
export class RoleService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
  ) {}

  /**
   * Grants a role now, inside the caller's transaction or a new one. Used by the governance
   * flow (after its checks and delays), by the server CLI, and by tests.
   * Idempotent: granting a role already held changes nothing and is not re-logged.
   */
  async grant(
    username: string,
    role: Exclude<PlatformRole, 'owner'>,
    grantedBy: string | null,
    opts: { reason?: string; source?: 'api' | 'cli' | 'governance'; tx?: Tx } = {},
  ): Promise<boolean> {
    const run = async (tx: Tx) => {
      const user = await this.userByName(username, tx);
      const inserted = await tx
        .insert(userRoles)
        .values({ userId: user.id, role, grantedBy })
        .onConflictDoNothing()
        .returning({ role: userRoles.role });
      if (!inserted.length) return false;
      await this.audit.record(
        {
          actorUserId: grantedBy,
          action: 'role.grant',
          targetType: 'user',
          targetId: user.id,
          metadata: {
            role,
            ...(opts.reason ? { reason: opts.reason } : {}),
            source: opts.source ?? 'cli',
          },
        },
        tx,
      );
      return true;
    };
    return opts.tx ? run(opts.tx) : this.db.transaction(run);
  }

  /** Removes a role at once. */
  async revoke(
    actor: RoleActor,
    username: string,
    role: PlatformRole,
    reason: string,
  ): Promise<void> {
    if (role === 'owner') {
      throw new AppError(403, ErrorCode.OWNER_IMMUTABLE, 'The owner role cannot be removed');
    }
    this.assertMayManage(actor, role);
    await this.db.transaction(async (tx) => {
      const user = await this.userByName(username, tx);
      if (user.id === actor.userId) {
        throw new AppError(400, ErrorCode.CANNOT_TARGET_SELF, 'You cannot remove your own role');
      }
      const removed = await tx
        .delete(userRoles)
        .where(and(eq(userRoles.userId, user.id), eq(userRoles.role, role)))
        .returning({ role: userRoles.role });
      if (!removed.length)
        throw new AppError(409, ErrorCode.ROLE_NOT_HELD, `${username} does not hold this role`);
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'role.revoke',
          targetType: 'user',
          targetId: user.id,
          metadata: { role, reason },
          ip: actor.ip ?? null,
        },
        tx,
      );
      await this.notifyOwner(
        {
          type: 'role_revoked',
          targetUsername: user.username,
          role,
          byUsername: actor.username,
          reason,
        },
        tx,
      );
    });
  }

  /** Throws unless `actor` may grant or remove `role`. */
  assertMayManage(actor: RoleActor, role: PlatformRole): void {
    if (actor.userId === null) return; // server CLI
    const granted = permissionsFor(actor.roles);
    const needed = role === 'moderator' ? Permission.ROLE_GRANT : Permission.ADMIN_ROLE_MANAGE;
    if (role === 'owner' || !granted.has(needed)) {
      throw AppError.forbidden(
        role === 'admin' ? 'Only the owner can appoint or remove admins' : undefined,
      );
    }
  }

  /**
   * Creates the first and only owner. Server CLI only: there is no HTTP route to this.
   * The account must exist and have a verified email.
   */
  async bootstrapOwner(username: string, outer?: Tx): Promise<{ userId: string }> {
    const run = async (tx: Tx) => {
      const user = await this.userByName(username, tx);
      if (!user.emailVerifiedAt) {
        throw new Error(`${username} must verify their email before becoming owner`);
      }
      const [existing] = await tx
        .select({ userId: userRoles.userId })
        .from(userRoles)
        .where(eq(userRoles.role, 'owner'));
      if (existing) throw new Error('An owner already exists. There can be only one.');
      await tx.insert(userRoles).values({ userId: user.id, role: 'owner', grantedBy: null });
      await this.audit.record(
        {
          actorUserId: null,
          action: 'role.owner_bootstrap',
          targetType: 'user',
          targetId: user.id,
          metadata: { source: 'cli' },
        },
        tx,
      );
      return { userId: user.id };
    };
    try {
      return await (outer ? run(outer) : this.db.transaction(run));
    } catch (err) {
      if (uniqueViolationConstraint(err) === 'uq_user_roles_single_owner') {
        throw new Error('An owner already exists. There can be only one.');
      }
      throw err;
    }
  }

  async ownerId(executor: DbExecutor = this.db): Promise<string | null> {
    const [row] = await executor
      .select({ userId: userRoles.userId })
      .from(userRoles)
      .where(eq(userRoles.role, 'owner'));
    return row?.userId ?? null;
  }

  /** Emails the owner a security notice, in the caller's transaction. */
  async notifyOwner(notice: SecurityNotice, tx: Tx): Promise<void> {
    const owner = await this.ownerId(tx);
    if (owner) {
      await this.jobs.enqueue(
        Jobs.email,
        { kind: 'security_notice', userId: owner, notice },
        { tx },
      );
    }
  }

  async rolesOf(userIds: string[], executor: DbExecutor = this.db) {
    if (!userIds.length) return [];
    return executor
      .select({ userId: userRoles.userId, role: userRoles.role })
      .from(userRoles)
      .where(inArray(userRoles.userId, userIds))
      .orderBy(asc(userRoles.role));
  }

  private async userByName(username: string, executor: DbExecutor) {
    const [user] = await executor.select().from(users).where(eq(users.username, username)).limit(1);
    if (!user) throw AppError.notFound(`No user named ${username}`);
    return user;
  }
}
