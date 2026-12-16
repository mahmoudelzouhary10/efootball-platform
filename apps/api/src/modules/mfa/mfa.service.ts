import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  ErrorCode,
  MfaEnrollmentResponse,
  MfaStatusResponse,
  RecoveryCodesResponse,
} from '@efp/contracts';
import { and, count, eq, isNull, lt, or } from 'drizzle-orm';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import type { RequestMeta } from '../../common/http/request-meta';
import { RateLimiter } from '../../common/rate-limit/rate-limiter.service';
import { APP_CONFIG, AppConfig } from '../../config/env';
import { DB, Database, DbExecutor, Tx } from '../../db/db.module';
import { mfaRecoveryCodes, userMfa, userRoles } from '../../db/schema';
import { PRIVILEGED_ROLES } from '../access/permissions';
import { AuditService } from '../audit/audit.service';
import { RateLimits } from '../identity/identity.constants';
import type { AuthContext } from '../identity/session.service';
import { SessionService } from '../identity/session.service';
import { Jobs, SecurityNotice } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
import { generateRecoveryCodes, isTotpCode, MfaCrypto } from './mfa-crypto';

export const TOTP_ISSUER = 'eFootball Platform';
/** Accept the previous and next 30-second step too (clock drift on phones). */
const TOTP_TOLERANCE_SECONDS = 30;
export const RECOVERY_CODE_COUNT = 10;

export type FactorUsed = 'totp' | 'recovery_code';

/**
 * Two-step verification with an authenticator app (TOTP, RFC 6238) and one-time recovery codes.
 *
 * Security properties (each has a test in mfa.int.test.ts):
 *  - secrets encrypted at rest (AES-256-GCM, bound to the user id);
 *  - a code is accepted once: the time step must be later than the last one used (replay);
 *  - attempts are rate limited per account;
 *  - recovery codes are stored as keyed one-way hashes and each works once;
 *  - enrolment is confirmed with a first code before it counts;
 *  - turning MFA on signs out every other session.
 */
@Injectable()
export class MfaService implements OnModuleInit {
  private readonly logger = new Logger('Mfa');
  private readonly crypto: MfaCrypto;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(APP_CONFIG) cfg: AppConfig,
    private readonly clock: Clock,
    private readonly rateLimiter: RateLimiter,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
  ) {
    this.crypto = new MfaCrypto(cfg.MFA_ENCRYPTION_KEY);
    this.devKey = cfg.mfaKeyIsDevFallback && cfg.NODE_ENV === 'development';
  }

  private readonly devKey: boolean;

  onModuleInit(): void {
    if (this.devKey) {
      this.logger.warn('MFA_ENCRYPTION_KEY is not set: using the public development key.');
    }
  }

  async status(auth: AuthContext): Promise<MfaStatusResponse> {
    const [row] = await this.db.select().from(userMfa).where(eq(userMfa.userId, auth.userId));
    return {
      enabled: !!row?.confirmedAt,
      pendingEnrollment: !!row && !row.confirmedAt,
      recoveryCodesRemaining: row?.confirmedAt ? await this.remainingCodes(auth.userId) : 0,
      required: auth.roles.some((r) => PRIVILEGED_ROLES.includes(r)),
    };
  }

  /** Starts (or restarts) enrolment. The secret is returned once and stored encrypted. */
  async startEnrollment(auth: AuthContext): Promise<MfaEnrollmentResponse> {
    await this.rateLimiter.consume(RateLimits.mfaEnrollByUser, auth.userId);
    const [row] = await this.db.select().from(userMfa).where(eq(userMfa.userId, auth.userId));
    if (row?.confirmedAt) {
      throw new AppError(409, ErrorCode.MFA_ALREADY_ENABLED, 'Two-step verification is already on');
    }
    const secret = generateSecret();
    const secretCiphertext = this.crypto.encryptSecret(secret, auth.userId);
    const now = this.clock.now();
    await this.db
      .insert(userMfa)
      .values({ userId: auth.userId, secretCiphertext, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: userMfa.userId,
        set: { secretCiphertext, lastUsedStep: null, updatedAt: now },
      });
    return {
      secret,
      otpauthUri: generateURI({ issuer: TOTP_ISSUER, label: auth.username, secret }),
    };
  }

  /**
   * Confirms enrolment with a first code. Issues the recovery codes (shown once), marks this
   * session as verified and signs out every other session.
   */
  async confirmEnrollment(
    auth: AuthContext,
    code: string,
    meta: RequestMeta,
  ): Promise<RecoveryCodesResponse> {
    await this.rateLimiter.consume(RateLimits.mfaVerifyByUser, auth.userId);
    if (!isTotpCode(code)) throw invalidCode();
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(userMfa)
        .where(eq(userMfa.userId, auth.userId))
        .for('update');
      if (!row) throw new AppError(409, ErrorCode.MFA_NOT_ENABLED, 'Start the setup first');
      if (row.confirmedAt) {
        throw new AppError(
          409,
          ErrorCode.MFA_ALREADY_ENABLED,
          'Two-step verification is already on',
        );
      }
      const step = this.matchTotp(row, code);
      if (step === null) throw invalidCode();
      const now = this.clock.now();
      await tx
        .update(userMfa)
        .set({ confirmedAt: now, lastUsedStep: step, updatedAt: now })
        .where(eq(userMfa.userId, auth.userId));
      const recoveryCodes = await this.replaceRecoveryCodes(auth.userId, tx);
      await this.sessions.markMfa(auth.sessionId, { verified: true, stepUp: true }, tx);
      await this.sessions.revokeAllForUser(auth.userId, auth.sessionId, tx);
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'mfa.enabled',
          targetType: 'user',
          targetId: auth.userId,
          ip: meta.ip,
        },
        tx,
      );
      await this.notify(auth.userId, { type: 'mfa_enabled' }, tx);
      await this.rateLimiter.reset(RateLimits.mfaVerifyByUser, auth.userId);
      return { recoveryCodes };
    });
  }

  /**
   * Checks a second factor for an account with MFA on: a 6-digit code (once per time step) or
   * an unused recovery code (once, ever). Rate limited. Throws MFA_CODE_INVALID on failure.
   */
  async verify(userId: string, code: string, meta: RequestMeta): Promise<FactorUsed> {
    await this.rateLimiter.consume(RateLimits.mfaVerifyByUser, userId);
    const [row] = await this.db.select().from(userMfa).where(eq(userMfa.userId, userId));
    if (!row?.confirmedAt)
      throw new AppError(409, ErrorCode.MFA_NOT_ENABLED, 'Two-step verification is off');

    if (isTotpCode(code)) {
      const step = this.matchTotp(row, code);
      if (step === null) throw invalidCode();
      // Atomic: two requests with the same code cannot both pass.
      const updated = await this.db
        .update(userMfa)
        .set({ lastUsedStep: step })
        .where(
          and(
            eq(userMfa.userId, userId),
            or(isNull(userMfa.lastUsedStep), lt(userMfa.lastUsedStep, step)),
          ),
        )
        .returning({ userId: userMfa.userId });
      if (!updated.length) throw invalidCode();
      await this.rateLimiter.reset(RateLimits.mfaVerifyByUser, userId);
      return 'totp';
    }

    const [used] = await this.db
      .update(mfaRecoveryCodes)
      .set({ usedAt: this.clock.now() })
      .where(
        and(
          eq(mfaRecoveryCodes.userId, userId),
          eq(mfaRecoveryCodes.codeHash, this.crypto.hashRecoveryCode(code, userId)),
          isNull(mfaRecoveryCodes.usedAt),
        ),
      )
      .returning({ id: mfaRecoveryCodes.id });
    if (!used) throw invalidCode();
    await this.audit.record({
      actorUserId: userId,
      action: 'mfa.recovery_code_used',
      targetType: 'user',
      targetId: userId,
      metadata: { remaining: await this.remainingCodes(userId) },
      ip: meta.ip,
    });
    await this.rateLimiter.reset(RateLimits.mfaVerifyByUser, userId);
    return 'recovery_code';
  }

  /** Step-up: a fresh code marks this session for sensitive actions for a few minutes. */
  async stepUp(auth: AuthContext, code: string, meta: RequestMeta): Promise<void> {
    if (!auth.mfaEnabled) {
      throw new AppError(
        403,
        ErrorCode.MFA_ENROLLMENT_REQUIRED,
        'Turn on two-step verification first',
      );
    }
    await this.verify(auth.userId, code, meta);
    await this.sessions.markMfa(auth.sessionId, { verified: true, stepUp: true });
  }

  /** Replaces every recovery code. The caller has passed step-up. */
  async regenerateRecoveryCodes(
    auth: AuthContext,
    meta: RequestMeta,
  ): Promise<RecoveryCodesResponse> {
    if (!auth.mfaEnabled)
      throw new AppError(409, ErrorCode.MFA_NOT_ENABLED, 'Two-step verification is off');
    return this.db.transaction(async (tx) => {
      const recoveryCodes = await this.replaceRecoveryCodes(auth.userId, tx);
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'mfa.recovery_codes_regenerated',
          targetType: 'user',
          targetId: auth.userId,
          ip: meta.ip,
        },
        tx,
      );
      await this.notify(auth.userId, { type: 'recovery_codes_regenerated' }, tx);
      return { recoveryCodes };
    });
  }

  /** Turns MFA off with a valid code. Not allowed while the account holds a staff role. */
  async disable(auth: AuthContext, code: string, meta: RequestMeta): Promise<void> {
    const [role] = await this.db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, auth.userId))
      .limit(1);
    if (role) {
      throw new AppError(
        403,
        ErrorCode.MFA_REQUIRED_FOR_ROLE,
        'Staff accounts must keep two-step verification on',
      );
    }
    await this.verify(auth.userId, code, meta);
    await this.db.transaction(async (tx) => {
      await this.removeFactors(auth.userId, tx);
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'mfa.disabled',
          targetType: 'user',
          targetId: auth.userId,
          ip: meta.ip,
        },
        tx,
      );
      await this.notify(auth.userId, { type: 'mfa_disabled' }, tx);
    });
  }

  /** Deletes the secret and all recovery codes. Used by disable and by owner recovery. */
  async removeFactors(userId: string, tx: Tx): Promise<void> {
    await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, userId));
    await tx.delete(userMfa).where(eq(userMfa.userId, userId));
  }

  async isEnabled(userId: string, executor: DbExecutor = this.db): Promise<boolean> {
    const [row] = await executor
      .select({ confirmedAt: userMfa.confirmedAt })
      .from(userMfa)
      .where(eq(userMfa.userId, userId));
    return !!row?.confirmedAt;
  }

  private matchTotp(row: typeof userMfa.$inferSelect, code: string): number | null {
    let secret: string;
    try {
      secret = this.crypto.decryptSecret(row.secretCiphertext, row.userId);
    } catch {
      this.logger.error(`Cannot decrypt the MFA secret of user ${row.userId} (wrong key?)`);
      return null;
    }
    const result = verifySync({
      secret,
      token: code,
      epoch: Math.floor(this.clock.now().getTime() / 1000),
      epochTolerance: TOTP_TOLERANCE_SECONDS,
      ...(row.lastUsedStep !== null ? { afterTimeStep: row.lastUsedStep } : {}),
    });
    return result.valid && 'timeStep' in result ? result.timeStep : null;
  }

  private async replaceRecoveryCodes(userId: string, tx: Tx): Promise<string[]> {
    const codes = generateRecoveryCodes(RECOVERY_CODE_COUNT);
    await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, userId));
    await tx
      .insert(mfaRecoveryCodes)
      .values(
        codes.map((c) => ({
          userId,
          codeHash: this.crypto.hashRecoveryCode(c, userId),
          createdAt: this.clock.now(),
        })),
      );
    return codes;
  }

  private async remainingCodes(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(mfaRecoveryCodes)
      .where(and(eq(mfaRecoveryCodes.userId, userId), isNull(mfaRecoveryCodes.usedAt)));
    return row?.n ?? 0;
  }

  private async notify(userId: string, notice: SecurityNotice, tx: Tx): Promise<void> {
    await this.jobs.enqueue(Jobs.email, { kind: 'security_notice', userId, notice }, { tx });
  }
}

function invalidCode(): AppError {
  return new AppError(400, ErrorCode.MFA_CODE_INVALID, 'That code is not valid');
}
