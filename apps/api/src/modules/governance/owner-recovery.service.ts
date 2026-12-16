import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { RateLimiter } from '../../common/rate-limit/rate-limiter.service';
import { DB, Database, Tx } from '../../db/db.module';
import { ownerRecoveryTokens, userRoles, users } from '../../db/schema';
import { RoleService } from '../access/role.service';
import { AuditService } from '../audit/audit.service';
import { generateToken, hashToken } from '../identity/crypto';
import { RateLimits } from '../identity/identity.constants';
import { PasswordService } from '../identity/password.service';
import { SessionService } from '../identity/session.service';
import { Jobs } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
import { MfaService } from '../mfa/mfa.service';

export class RecoveryRefused extends Error {}

export interface RecoveryResult {
  /** The replacement token. Shown once; store it offline again. */
  newToken: string;
  passwordChanged: boolean;
}

/**
 * Break-glass recovery for the platform owner (docs/operations/owner-recovery.md).
 *
 * Using it requires BOTH shell access to the server (it is a CLI; no HTTP route calls
 * `recover`) AND the sealed recovery token issued at bootstrap. It resets the owner's
 * two-step verification, signs out every session, can set a new password, and issues a new
 * token. Every attempt, failed or not, is audited, and a success is emailed to the owner.
 */
@Injectable()
export class OwnerRecoveryService {
  private readonly logger = new Logger('OwnerRecovery');

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly rateLimiter: RateLimiter,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
    private readonly sessions: SessionService,
    private readonly mfa: MfaService,
    private readonly passwords: PasswordService,
    private readonly roles: RoleService,
  ) {}

  /** Creates the owner and the first recovery token, atomically. Server CLI only. */
  async bootstrap(username: string): Promise<{ token: string }> {
    return this.db.transaction(async (tx) => {
      const { userId } = await this.roles.bootstrapOwner(username, tx);
      return { token: await this.issue(userId, null, tx) };
    });
  }

  /** Issues a new recovery token for the owner and revokes the previous one. */
  async issue(ownerUserId: string, actorUserId: string | null, tx?: Tx): Promise<string> {
    const run = async (t: Tx) => {
      await this.assertOwner(ownerUserId, t);
      const now = this.clock.now();
      await t
        .update(ownerRecoveryTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(ownerRecoveryTokens.userId, ownerUserId),
            isNull(ownerRecoveryTokens.usedAt),
            isNull(ownerRecoveryTokens.revokedAt),
          ),
        );
      const token = generateToken();
      await t
        .insert(ownerRecoveryTokens)
        .values({ userId: ownerUserId, tokenHash: hashToken(token), createdAt: now });
      await this.audit.record(
        {
          actorUserId,
          action: 'owner.recovery_token_issued',
          targetType: 'user',
          targetId: ownerUserId,
        },
        t,
      );
      return token;
    };
    return tx ? run(tx) : this.db.transaction(run);
  }

  async recover(username: string, token: string, newPassword?: string): Promise<RecoveryResult> {
    const [user] = await this.db.select().from(users).where(eq(users.username, username)).limit(1);
    if (!user) throw new RecoveryRefused('Recovery refused.');
    await this.rateLimiter.consume(RateLimits.ownerRecoveryFailures, user.id).catch(() => {
      throw new RecoveryRefused('Too many failed attempts. Wait an hour.');
    });

    if (newPassword) await this.passwords.assertAcceptable(newPassword, user);
    const passwordHash = newPassword ? await this.passwords.hash(newPassword) : null;

    try {
      const result = await this.db.transaction(async (tx) => {
        const now = this.clock.now();
        const [used] = await tx
          .update(ownerRecoveryTokens)
          .set({ usedAt: now })
          .where(
            and(
              eq(ownerRecoveryTokens.tokenHash, hashToken(token)),
              eq(ownerRecoveryTokens.userId, user.id),
              isNull(ownerRecoveryTokens.usedAt),
              isNull(ownerRecoveryTokens.revokedAt),
            ),
          )
          .returning({ id: ownerRecoveryTokens.id });
        if (!used) throw new RecoveryRefused('Recovery refused.');
        // The token is bound to the user, but check the role too: it must still be the owner.
        await this.assertOwner(user.id, tx);

        await this.mfa.removeFactors(user.id, tx);
        await this.sessions.revokeAllForUser(user.id, undefined, tx);
        if (passwordHash) {
          await tx
            .update(users)
            .set({ passwordHash, passwordChangedAt: now, updatedAt: now })
            .where(eq(users.id, user.id));
        }
        await this.audit.record(
          {
            actorUserId: null,
            action: 'owner.recovered',
            targetType: 'user',
            targetId: user.id,
            metadata: { source: 'cli', passwordChanged: !!passwordHash },
          },
          tx,
        );
        await this.jobs.enqueue(
          Jobs.email,
          {
            kind: 'security_notice',
            userId: user.id,
            notice: { type: 'owner_recovery_used', at: now.toISOString() },
          },
          { tx },
        );
        const newToken = await this.issue(user.id, null, tx);
        return { newToken, passwordChanged: !!passwordHash };
      });
      await this.rateLimiter.reset(RateLimits.ownerRecoveryFailures, user.id);
      return result;
    } catch (err) {
      if (err instanceof RecoveryRefused || err instanceof AppError) {
        // The failed attempt is recorded outside the rolled-back transaction.
        await this.audit.record({
          actorUserId: null,
          action: 'owner.recovery_failed',
          targetType: 'user',
          targetId: user.id,
          metadata: { source: 'cli' },
        });
        this.logger.warn(`Owner recovery refused for ${username}`);
        if (err instanceof AppError) throw new RecoveryRefused('Recovery refused.');
      }
      throw err;
    }
  }

  private async assertOwner(userId: string, tx: Tx): Promise<void> {
    const [role] = await tx
      .select()
      .from(userRoles)
      .where(and(eq(userRoles.userId, userId), eq(userRoles.role, 'owner')));
    if (!role) throw new RecoveryRefused('Recovery refused.');
  }
}
