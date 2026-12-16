import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import type { SessionItem } from '@efp/contracts';
import { describeDevice, networkHint } from './device';
import { Clock } from '../../common/clock';
import type { RequestMeta } from '../../common/http/request-meta';
import { DB, Database, DbExecutor } from '../../db/db.module';
import { PlatformRole, sessions, userMfa, userRoles, users } from '../../db/schema';
import { generateToken, hashToken } from './crypto';
import {
  SESSION_ABSOLUTE_TTL_MS,
  SESSION_IDLE_TTL_MS,
  SESSION_TOUCH_INTERVAL_MS,
} from './identity.constants';

/** The authenticated principal attached to a request. */
export interface AuthContext {
  sessionId: string;
  userId: string;
  username: string;
  email: string;
  emailVerified: boolean;
  roles: PlatformRole[];
  /** The account has confirmed two-step verification. */
  mfaEnabled: boolean;
  /** This session was opened or upgraded with a second factor. */
  sessionMfaVerified: boolean;
  /** Last fresh code entry in this session (step-up), or null. */
  stepUpAt: Date | null;
}

@Injectable()
export class SessionService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  /** Creates a new session. Always a fresh token: prevents session fixation. */
  async create(
    userId: string,
    meta: RequestMeta,
    executor: DbExecutor = this.db,
    opts: { mfaVerified?: boolean } = {},
  ): Promise<{ token: string; absoluteExpiresAt: Date; sessionId: string }> {
    const token = generateToken();
    const now = this.clock.now();
    const absoluteExpiresAt = new Date(now.getTime() + SESSION_ABSOLUTE_TTL_MS);
    const [row] = await executor
      .insert(sessions)
      .values({
        userId,
        tokenHash: hashToken(token),
        createdAt: now,
        lastSeenAt: now,
        idleExpiresAt: minDate(new Date(now.getTime() + SESSION_IDLE_TTL_MS), absoluteExpiresAt),
        absoluteExpiresAt,
        ip: meta.ip,
        userAgent: meta.userAgent,
        // A fresh sign-in with a code also counts as a step-up for the next few minutes.
        mfaVerifiedAt: opts.mfaVerified ? now : null,
        stepUpAt: opts.mfaVerified ? now : null,
      })
      .returning({ id: sessions.id });
    return { token, absoluteExpiresAt, sessionId: row!.id };
  }

  /**
   * Resolves a cookie token to an AuthContext, or null if the session is unknown, revoked,
   * expired, or belongs to a disabled account. Extends the idle expiry (throttled).
   */
  async resolve(token: string): Promise<AuthContext | null> {
    const now = this.clock.now();
    const [row] = await this.db
      .select({
        sessionId: sessions.id,
        revokedAt: sessions.revokedAt,
        lastSeenAt: sessions.lastSeenAt,
        idleExpiresAt: sessions.idleExpiresAt,
        absoluteExpiresAt: sessions.absoluteExpiresAt,
        userId: users.id,
        username: users.username,
        email: users.email,
        status: users.status,
        emailVerifiedAt: users.emailVerifiedAt,
        mfaVerifiedAt: sessions.mfaVerifiedAt,
        stepUpAt: sessions.stepUpAt,
        mfaConfirmedAt: userMfa.confirmedAt,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .leftJoin(userMfa, eq(userMfa.userId, sessions.userId))
      .where(eq(sessions.tokenHash, hashToken(token)))
      .limit(1);

    if (!row || row.revokedAt || row.status !== 'active') return null;
    if (row.idleExpiresAt <= now || row.absoluteExpiresAt <= now) return null;

    if (now.getTime() - row.lastSeenAt.getTime() >= SESSION_TOUCH_INTERVAL_MS) {
      await this.db
        .update(sessions)
        .set({
          lastSeenAt: now,
          idleExpiresAt: minDate(
            new Date(now.getTime() + SESSION_IDLE_TTL_MS),
            row.absoluteExpiresAt,
          ),
        })
        .where(eq(sessions.id, row.sessionId));
    }

    const roles = await this.db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, row.userId));

    return {
      sessionId: row.sessionId,
      userId: row.userId,
      username: row.username,
      email: row.email,
      emailVerified: row.emailVerifiedAt !== null,
      roles: roles.map((r) => r.role),
      mfaEnabled: row.mfaConfirmedAt !== null,
      // Only a verification made under the current enrolment counts: after MFA is reset and set
      // up again, older sessions must sign in again.
      sessionMfaVerified:
        row.mfaConfirmedAt !== null &&
        row.mfaVerifiedAt !== null &&
        row.mfaVerifiedAt >= row.mfaConfirmedAt,
      stepUpAt:
        row.mfaConfirmedAt !== null && row.stepUpAt !== null && row.stepUpAt >= row.mfaConfirmedAt
          ? row.stepUpAt
          : null,
    };
  }

  /** The user's live sessions, newest activity first. */
  async listForUser(userId: string, currentSessionId: string): Promise<SessionItem[]> {
    const now = this.clock.now();
    const rows = await this.db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
          gt(sessions.idleExpiresAt, now),
          gt(sessions.absoluteExpiresAt, now),
        ),
      )
      .orderBy(desc(sessions.lastSeenAt));
    return rows.map((r) => ({
      id: r.id,
      current: r.id === currentSessionId,
      createdAt: r.createdAt.toISOString(),
      lastSeenAt: r.lastSeenAt.toISOString(),
      device: describeDevice(r.userAgent),
      networkHint: networkHint(r.ip),
      mfaVerified: r.mfaVerifiedAt !== null,
    }));
  }

  /** Revokes one of the user's own sessions. Returns false if it is not theirs or already gone. */
  async revokeOwn(userId: string, sessionId: string): Promise<boolean> {
    if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return false;
    const rows = await this.db
      .update(sessions)
      .set({ revokedAt: this.clock.now() })
      .where(
        and(eq(sessions.id, sessionId), eq(sessions.userId, userId), isNull(sessions.revokedAt)),
      )
      .returning({ id: sessions.id });
    return rows.length === 1;
  }

  /** Marks a session as verified with a second factor (after enrolment or step-up). */
  async markMfa(
    sessionId: string,
    fields: { verified?: boolean; stepUp?: boolean },
    executor: DbExecutor = this.db,
  ): Promise<void> {
    const now = this.clock.now();
    await executor
      .update(sessions)
      .set({
        ...(fields.verified ? { mfaVerifiedAt: now } : {}),
        ...(fields.stepUp ? { stepUpAt: now } : {}),
      })
      .where(eq(sessions.id, sessionId));
  }

  async revoke(sessionId: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ revokedAt: this.clock.now() })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
  }

  /** Revokes every live session of a user, optionally keeping one (the caller's). */
  async revokeAllForUser(
    userId: string,
    exceptSessionId?: string,
    executor: DbExecutor = this.db,
  ): Promise<void> {
    await executor
      .update(sessions)
      .set({ revokedAt: this.clock.now() })
      .where(
        and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
          exceptSessionId ? ne(sessions.id, exceptSessionId) : undefined,
        ),
      );
  }
}

function minDate(a: Date, b: Date): Date {
  return a < b ? a : b;
}
