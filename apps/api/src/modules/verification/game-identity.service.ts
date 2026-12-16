import { randomInt } from 'node:crypto';
import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import {
  ConflictClaimInput,
  ConflictItem,
  ErrorCode,
  GameIdentityEvent,
  MyVerificationResponse,
  normalizeGameId,
  SubmitVerificationInput,
  VERIFICATION_REQUIRED_CONTEXTS,
  VerificationConfigResponse,
  VerificationContext,
  VerificationMethodName,
  VerificationQueueItem,
  VerificationQueueResponse,
  AppealQueueItem,
} from '@efp/contracts';
import { and, desc, eq, gt, inArray, isNull, lte, ne, or } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { RateLimiter } from '../../common/rate-limit/rate-limiter.service';
import { APP_CONFIG, AppConfig } from '../../config/env';
import { DB, Database, DbExecutor, Tx, uniqueViolationConstraint } from '../../db/db.module';
import {
  clanMemberships,
  gameIdAppeals,
  gameIdConflicts,
  gameIdentities,
  gameIdentityEvents,
  GameIdentityStatus,
  gameIdVerifications,
  media,
  playerProfiles,
  users,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../identity/session.service';
import { Jobs, SecurityNotice } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
import { MediaService } from '../media/media.service';
import { Permission, permissionsFor } from '../access/permissions';

type Identity = typeof gameIdentities.$inferSelect;
type Verification = typeof gameIdVerifications.$inferSelect;

/** Statuses from which the player may start a verification. */
const STARTABLE: readonly GameIdentityStatus[] = [
  'unverified',
  'rejected',
  'reverification_required',
];
/** Characters that can't be confused with each other on a phone screen. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** How long after a decision it can be appealed. */
export const APPEAL_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const STARTS_PER_DAY = { name: 'game-id-verify:user', limit: 5, windowSeconds: 24 * 60 * 60 };
const CLAIMS_PER_DAY = { name: 'game-id-conflict:user', limit: 3, windowSeconds: 24 * 60 * 60 };

/**
 * Game ID verification (P02-04; O-5, O-18 and O-122 as approved).
 *
 * What it guarantees: one active claim per Game ID (database index); every status change is
 * recorded with who and why (events and the audit log); nobody decides their own case, a
 * clan mate's, or the appeal of a decision they took (service checks and database CHECKs);
 * history is never rewritten (a changed Game ID is a new identity row).
 *
 * What it does not: it can't prove a person doesn't share their game account with someone
 * else, and it can't read anything from KONAMI. A reviewer's judgement of the evidence is the
 * basis of every decision; screenshots are supporting material only.
 */
@Injectable()
export class GameIdentityService implements OnModuleInit {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly clock: Clock,
    private readonly rateLimiter: RateLimiter,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
    private readonly media: MediaService,
  ) {}

  onModuleInit(): void {
    this.jobs.register(Jobs.verificationSweep, async () => {
      await this.expireDue();
    });
  }

  // ── configuration ──────────────────────────────────────────────────────────

  config(): VerificationConfigResponse {
    return {
      methods: [
        { method: 'live_challenge', enabled: this.cfg.GAME_ID_LIVE_CHALLENGE_ENABLED },
        { method: 'recording', enabled: true },
        { method: 'live_call', enabled: true },
      ],
      challengeTtlHours: this.cfg.GAME_ID_CHALLENGE_TTL_HOURS,
    };
  }

  /** A fresh single-use code, e.g. EFP-K7Q4M. Format and length are configurable. */
  newChallengeCode(): string {
    let body = '';
    for (let i = 0; i < this.cfg.GAME_ID_CHALLENGE_LENGTH; i++) {
      body += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    }
    return this.cfg.GAME_ID_CHALLENGE_PREFIX
      ? `${this.cfg.GAME_ID_CHALLENGE_PREFIX}-${body}`
      : body;
  }

  // ── hooks from the players module (same transaction as the profile change) ──

  async onProfileCreated(profileId: string, userId: string, gameId: string, tx: Tx): Promise<void> {
    await this.insertIdentity(profileId, userId, gameId, 'unverified', userId, null, tx);
  }

  /**
   * The player changed their Game ID. The old identity is closed with its status intact; the
   * new one starts unverified, or as "verify again" if the player was verified before. Any
   * open verification of the old ID is cancelled.
   */
  async onGameIdChanged(
    profileId: string,
    userId: string,
    newGameId: string,
    tx: Tx,
  ): Promise<void> {
    const current = await this.current(profileId, tx, true);
    const now = this.clock.now();
    let next: GameIdentityStatus = 'unverified';
    if (current) {
      await this.cancelOpenVerifications(current.id, tx);
      await tx
        .update(gameIdentities)
        .set({ supersededAt: now })
        .where(eq(gameIdentities.id, current.id));
      if (current.status === 'verified' || current.status === 'reverification_required') {
        next = 'reverification_required';
      }
    }
    await this.insertIdentity(profileId, userId, newGameId, next, userId, 'Game ID changed', tx);
    await this.mirror(profileId, null, tx);
  }

  // ── the player ─────────────────────────────────────────────────────────────

  async mine(userId: string): Promise<MyVerificationResponse> {
    const [profile] = await this.db
      .select({ id: playerProfiles.id })
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, userId));
    const identity = profile ? await this.current(profile.id, this.db) : null;
    if (!identity) return { identity: null, request: null, history: [], config: this.config() };

    const [request] = await this.db
      .select()
      .from(gameIdVerifications)
      .where(eq(gameIdVerifications.identityId, identity.id))
      .orderBy(desc(gameIdVerifications.createdAt))
      .limit(1);
    const events = await this.db
      .select()
      .from(gameIdentityEvents)
      .where(eq(gameIdentityEvents.identityId, identity.id))
      .orderBy(desc(gameIdentityEvents.createdAt))
      .limit(50);
    const appealable = await this.appealableEvent(identity, this.db);
    const [openAppeal] = await this.db
      .select({ status: gameIdAppeals.status })
      .from(gameIdAppeals)
      .where(eq(gameIdAppeals.identityId, identity.id))
      .orderBy(desc(gameIdAppeals.createdAt))
      .limit(1);
    return {
      identity: {
        id: identity.id,
        gameId: identity.gameId,
        status: identity.status,
        statusChangedAt: identity.statusChangedAt.toISOString(),
      },
      request: request
        ? {
            id: request.id,
            method: request.method,
            status: request.status,
            challengeCode: request.challengeCode,
            expiresAt: request.expiresAt.toISOString(),
            decisionReason: request.decisionReason,
            appealStatus: openAppeal?.status ?? null,
            canAppeal: !!appealable,
          }
        : null,
      history: events.map(toEvent),
      config: this.config(),
    };
  }

  async start(auth: AuthContext, method: VerificationMethodName): Promise<void> {
    if (!this.config().methods.find((m) => m.method === method)?.enabled) {
      throw new AppError(
        409,
        ErrorCode.VERIFICATION_METHOD_DISABLED,
        'This method is not available yet',
      );
    }
    await this.rateLimiter.consume(STARTS_PER_DAY, auth.userId);
    await this.db.transaction(async (tx) => {
      const identity = await this.currentForUser(auth.userId, tx, true);
      if (identity.status === 'pending_verification') {
        throw new AppError(409, ErrorCode.VERIFICATION_OPEN, 'A verification is already open');
      }
      if (!STARTABLE.includes(identity.status)) {
        throw new AppError(
          409,
          ErrorCode.VERIFICATION_NOT_ALLOWED,
          identity.status === 'verified'
            ? 'This Game ID is already verified'
            : 'A revoked verification can only be appealed',
        );
      }
      const now = this.clock.now();
      const expiresAt = new Date(now.getTime() + this.cfg.GAME_ID_CHALLENGE_TTL_HOURS * 3_600_000);
      const previousStatus = identity.status;
      let id: string;
      try {
        await this.setStatus(identity, 'pending_verification', auth.userId, null, tx);
        [{ id }] = (await tx
          .insert(gameIdVerifications)
          .values({
            identityId: identity.id,
            userId: auth.userId,
            method,
            previousStatus,
            challengeCode: this.newChallengeCode(),
            createdAt: now,
            expiresAt,
          })
          .returning({ id: gameIdVerifications.id })) as [{ id: string }];
      } catch (err) {
        if (uniqueViolationConstraint(err) === 'uq_game_identity_active_claim') {
          throw new AppError(
            409,
            ErrorCode.GAME_ID_CLAIMED,
            'Another profile is verifying or holds this Game ID',
          );
        }
        throw err;
      }
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'game_id.verification_started',
          targetType: 'game_identity',
          targetId: identity.id,
          metadata: { verificationId: id, method },
        },
        tx,
      );
    });
  }

  /** The player says the code is in place, and attaches supporting material. */
  async submit(auth: AuthContext, input: SubmitVerificationInput): Promise<void> {
    await this.db.transaction(async (tx) => {
      const identity = await this.currentForUser(auth.userId, tx);
      const v = await this.openVerification(identity.id, tx);
      if (!v) throw new AppError(409, ErrorCode.VERIFICATION_NOT_OPEN, 'No verification is open');
      for (const mediaId of input.evidenceMediaIds) {
        await this.media.assertOwned(mediaId, auth.userId, 'verification_evidence', tx);
      }
      if (v.method === 'recording' && !input.recordingUrl && !input.evidenceMediaIds.length) {
        throw AppError.validation({ recordingUrl: ['recording_required'] });
      }
      await tx
        .update(gameIdVerifications)
        .set({
          status: 'submitted',
          submittedAt: this.clock.now(),
          evidenceMediaIds: input.evidenceMediaIds,
          recordingUrl: input.recordingUrl ?? null,
          playerNote: input.note ?? null,
        })
        .where(eq(gameIdVerifications.id, v.id));
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'game_id.verification_submitted',
          targetType: 'game_identity',
          targetId: identity.id,
          metadata: { verificationId: v.id, evidenceFiles: input.evidenceMediaIds.length },
        },
        tx,
      );
    });
  }

  async cancel(auth: AuthContext): Promise<void> {
    await this.db.transaction(async (tx) => {
      const identity = await this.currentForUser(auth.userId, tx, true);
      const v = await this.openVerification(identity.id, tx);
      if (!v) throw new AppError(409, ErrorCode.VERIFICATION_NOT_OPEN, 'No verification is open');
      await tx
        .update(gameIdVerifications)
        .set({ status: 'cancelled' })
        .where(eq(gameIdVerifications.id, v.id));
      await this.setStatus(identity, v.previousStatus, auth.userId, 'Cancelled by the player', tx);
    });
  }

  async appeal(auth: AuthContext, statement: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const identity = await this.currentForUser(auth.userId, tx, true);
      const event = await this.appealableEvent(identity, tx);
      if (!event) {
        throw new AppError(409, ErrorCode.APPEAL_NOT_ALLOWED, 'There is no decision to appeal');
      }
      await tx.insert(gameIdAppeals).values({
        identityId: identity.id,
        userId: auth.userId,
        kind: event.toStatus === 'rejected' ? 'rejection' : 'revocation',
        eventId: event.id,
        originalDecidedBy: event.actorUserId,
        statement,
        createdAt: this.clock.now(),
      });
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'game_id.appealed',
          targetType: 'game_identity',
          targetId: identity.id,
          metadata: { eventId: event.id },
        },
        tx,
      );
    });
  }

  /** Someone else's profile holds a Game ID this player says is theirs. */
  async claimConflict(auth: AuthContext, input: ConflictClaimInput): Promise<void> {
    await this.rateLimiter.consume(CLAIMS_PER_DAY, auth.userId);
    const normalized = normalizeGameId(input.gameId);
    await this.db.transaction(async (tx) => {
      const [holder] = await tx
        .select()
        .from(gameIdentities)
        .where(
          and(eq(gameIdentities.gameIdNormalized, normalized), isNull(gameIdentities.supersededAt)),
        );
      if (!holder)
        throw AppError.notFound('No profile holds this Game ID. You can set it on yours.');
      if (holder.userId === auth.userId) {
        throw new AppError(
          400,
          ErrorCode.CANNOT_TARGET_SELF,
          'This Game ID is already on your profile',
        );
      }
      try {
        const [row] = await tx
          .insert(gameIdConflicts)
          .values({
            claimantUserId: auth.userId,
            holderIdentityId: holder.id,
            gameIdNormalized: normalized,
            statement: input.statement,
            createdAt: this.clock.now(),
          })
          .returning({ id: gameIdConflicts.id });
        await this.audit.record(
          {
            actorUserId: auth.userId,
            action: 'game_id.conflict_opened',
            targetType: 'game_identity',
            targetId: holder.id,
            metadata: { conflictId: row!.id },
          },
          tx,
        );
      } catch (err) {
        if (uniqueViolationConstraint(err) === 'uq_conflict_open') {
          throw new AppError(
            409,
            ErrorCode.CONFLICT_EXISTS,
            'You already have an open claim on this Game ID',
          );
        }
        throw err;
      }
    });
  }

  // ── reviewers ──────────────────────────────────────────────────────────────

  async queue(actor: AuthContext): Promise<VerificationQueueResponse> {
    const open = await this.db
      .select({
        v: gameIdVerifications,
        i: gameIdentities,
        username: users.username,
        displayName: playerProfiles.displayName,
      })
      .from(gameIdVerifications)
      .innerJoin(gameIdentities, eq(gameIdentities.id, gameIdVerifications.identityId))
      .innerJoin(users, eq(users.id, gameIdVerifications.userId))
      .innerJoin(playerProfiles, eq(playerProfiles.id, gameIdentities.playerProfileId))
      .where(inArray(gameIdVerifications.status, ['awaiting_player', 'submitted']))
      .orderBy(gameIdVerifications.createdAt)
      .limit(200);
    const appeals = await this.db
      .select({
        a: gameIdAppeals,
        i: gameIdentities,
        username: users.username,
        displayName: playerProfiles.displayName,
      })
      .from(gameIdAppeals)
      .innerJoin(gameIdentities, eq(gameIdentities.id, gameIdAppeals.identityId))
      .innerJoin(users, eq(users.id, gameIdAppeals.userId))
      .innerJoin(playerProfiles, eq(playerProfiles.id, gameIdentities.playerProfileId))
      .where(eq(gameIdAppeals.status, 'open'))
      .orderBy(gameIdAppeals.createdAt)
      .limit(200);

    const verifications: VerificationQueueItem[] = [];
    for (const { v, i, username, displayName } of open) {
      verifications.push({
        id: v.id,
        username,
        displayName,
        gameId: i.gameId,
        method: v.method,
        status: v.status,
        challengeCode: v.challengeCode,
        createdAt: v.createdAt.toISOString(),
        submittedAt: v.submittedAt?.toISOString() ?? null,
        expiresAt: v.expiresAt.toISOString(),
        evidenceUrls: v.evidenceMediaIds.map(evidenceUrl),
        recordingUrl: v.recordingUrl,
        note: v.playerNote,
        priorIdentities: await this.priorClaims(i, this.db),
        conflictOfInterest: await this.hasConflict(actor.userId, [v.userId], this.db),
      });
    }
    const appealItems: AppealQueueItem[] = [];
    for (const { a, i, username, displayName } of appeals) {
      const [event] = await this.db
        .select({ reason: gameIdentityEvents.reason })
        .from(gameIdentityEvents)
        .where(eq(gameIdentityEvents.id, a.eventId));
      appealItems.push({
        id: a.id,
        username,
        displayName,
        gameId: i.gameId,
        kind: a.kind,
        statement: a.statement,
        createdAt: a.createdAt.toISOString(),
        decidedBy: a.originalDecidedBy ? await this.username(a.originalDecidedBy) : null,
        decisionReason: event?.reason ?? null,
        priorIdentities: await this.priorClaims(i, this.db),
        conflictOfInterest:
          a.originalDecidedBy === actor.userId ||
          (await this.hasConflict(actor.userId, [a.userId], this.db)),
      });
    }
    return { verifications, appeals: appealItems };
  }

  async approve(actor: AuthContext, id: string, reason: string): Promise<void> {
    await this.decide(actor, id, 'approved', reason);
  }

  async reject(actor: AuthContext, id: string, reason: string): Promise<void> {
    await this.decide(actor, id, 'rejected', reason);
  }

  async decideAppeal(
    actor: AuthContext,
    appealId: string,
    outcome: 'upheld' | 'overturned',
    reason: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [a] = await tx
        .select()
        .from(gameIdAppeals)
        .where(eq(gameIdAppeals.id, appealId))
        .for('update');
      if (!a) throw AppError.notFound('No such appeal');
      if (a.status !== 'open')
        throw new AppError(409, ErrorCode.VERIFICATION_NOT_OPEN, 'This appeal is decided');
      if (a.originalDecidedBy === actor.userId) {
        throw new AppError(
          403,
          ErrorCode.REVIEWER_CONFLICT,
          'Someone else must decide an appeal of your decision',
        );
      }
      await this.assertNoConflict(actor.userId, [a.userId], tx);
      const now = this.clock.now();
      await tx
        .update(gameIdAppeals)
        .set({ status: outcome, decidedBy: actor.userId, decidedAt: now, decisionReason: reason })
        .where(eq(gameIdAppeals.id, a.id));
      const identity = await this.lockIdentity(a.identityId, tx);
      const expected: GameIdentityStatus =
        a.kind === 'rejection' ? 'rejected' : 'verification_revoked';
      if (outcome === 'overturned' && !identity.supersededAt && identity.status === expected) {
        await this.setStatus(
          identity,
          'verified',
          actor.userId,
          `Appeal overturned: ${reason}`,
          tx,
        );
      }
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'game_id.appeal_decided',
          targetType: 'game_identity',
          targetId: a.identityId,
          metadata: { appealId: a.id, outcome, reason },
        },
        tx,
      );
      await this.notify(a.userId, { type: 'game_id_appeal_decided', outcome, reason }, tx);
    });
  }

  /** Admin or owner, step-up: a verified Game ID is no longer trusted. */
  async revoke(actor: AuthContext, identityId: string, reason: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const identity = await this.lockIdentity(identityId, tx);
      if (identity.supersededAt)
        throw new AppError(409, ErrorCode.VERIFICATION_NOT_ALLOWED, 'This is a past Game ID');
      if (identity.status !== 'verified' && identity.status !== 'reverification_required') {
        throw new AppError(
          409,
          ErrorCode.VERIFICATION_NOT_ALLOWED,
          'Only a verified Game ID can be revoked',
        );
      }
      await this.assertNoConflict(actor.userId, [identity.userId], tx);
      await this.cancelOpenVerifications(identity.id, tx);
      await this.setStatus(identity, 'verification_revoked', actor.userId, reason, tx);
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'game_id.revoked',
          targetType: 'game_identity',
          targetId: identity.id,
          metadata: { reason },
        },
        tx,
      );
      await this.notify(identity.userId, { type: 'game_id_revoked', reason }, tx);
    });
  }

  /** Admin or owner, step-up: the player must pass a new verification. */
  async requireReverification(
    actor: AuthContext,
    identityId: string,
    reason: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const identity = await this.lockIdentity(identityId, tx);
      if (identity.supersededAt || identity.status !== 'verified') {
        throw new AppError(
          409,
          ErrorCode.VERIFICATION_NOT_ALLOWED,
          'Only a current, verified Game ID',
        );
      }
      await this.assertNoConflict(actor.userId, [identity.userId], tx);
      await this.setStatus(identity, 'reverification_required', actor.userId, reason, tx);
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'game_id.reverification_required',
          targetType: 'game_identity',
          targetId: identity.id,
          metadata: { reason },
        },
        tx,
      );
      await this.notify(identity.userId, { type: 'game_id_reverification_required', reason }, tx);
    });
  }

  async conflicts(actor: AuthContext): Promise<ConflictItem[]> {
    const rows = await this.db
      .select({ c: gameIdConflicts, i: gameIdentities })
      .from(gameIdConflicts)
      .innerJoin(gameIdentities, eq(gameIdentities.id, gameIdConflicts.holderIdentityId))
      .orderBy(desc(gameIdConflicts.createdAt))
      .limit(200);
    const out: ConflictItem[] = [];
    for (const { c, i } of rows) {
      out.push({
        id: c.id,
        claimant: await this.username(c.claimantUserId),
        holder: await this.username(i.userId),
        gameId: i.gameId,
        holderStatus: i.status,
        statement: c.statement,
        status: c.status,
        createdAt: c.createdAt.toISOString(),
        decisionReason: c.decisionReason,
        conflictOfInterest: await this.hasConflict(
          actor.userId,
          [c.claimantUserId, i.userId],
          this.db,
        ),
      });
    }
    return out;
  }

  /**
   * A reviewer decides an ownership conflict. The Game ID never moves to the claimant here:
   * the outcome only changes what the current holder must do.
   */
  async decideConflict(
    actor: AuthContext,
    conflictId: string,
    outcome: 'dismissed' | 'reverification_required' | 'revoked',
    reason: string,
  ): Promise<void> {
    if (outcome === 'revoked' && !permissionsFor(actor.roles).has(Permission.GAME_ID_REVOKE)) {
      throw AppError.forbidden('Only an admin or the owner can revoke a verification');
    }
    await this.db.transaction(async (tx) => {
      const [c] = await tx
        .select()
        .from(gameIdConflicts)
        .where(eq(gameIdConflicts.id, conflictId))
        .for('update');
      if (!c) throw AppError.notFound('No such claim');
      if (c.status !== 'open')
        throw new AppError(409, ErrorCode.VERIFICATION_NOT_OPEN, 'This claim is decided');
      const holder = await this.lockIdentity(c.holderIdentityId, tx);
      await this.assertNoConflict(actor.userId, [c.claimantUserId, holder.userId], tx);
      const now = this.clock.now();
      await tx
        .update(gameIdConflicts)
        .set({ status: outcome, decidedBy: actor.userId, decidedAt: now, decisionReason: reason })
        .where(eq(gameIdConflicts.id, c.id));
      if (!holder.supersededAt && outcome !== 'dismissed') {
        await this.cancelOpenVerifications(holder.id, tx);
        const fresh = await this.lockIdentity(holder.id, tx);
        await this.setStatus(
          fresh,
          outcome === 'revoked' ? 'verification_revoked' : 'reverification_required',
          actor.userId,
          `Ownership claim: ${reason}`,
          tx,
        );
        await this.notify(
          holder.userId,
          outcome === 'revoked'
            ? { type: 'game_id_revoked', reason }
            : { type: 'game_id_reverification_required', reason },
          tx,
        );
      }
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'game_id.conflict_decided',
          targetType: 'game_identity',
          targetId: holder.id,
          metadata: { conflictId: c.id, outcome, reason },
        },
        tx,
      );
      await this.notify(
        c.claimantUserId,
        { type: 'game_id_conflict_decided', outcome, reason },
        tx,
      );
    });
  }

  /** Evidence files: the player who uploaded them, or a reviewer (not one with a conflict). */
  async evidence(actor: AuthContext, mediaId: string) {
    const [file] = await this.db
      .select({ owner: media.ownerUserId })
      .from(media)
      .where(and(eq(media.id, mediaId), eq(media.kind, 'verification_evidence')));
    if (!file) throw AppError.notFound();
    const isOwner = file.owner === actor.userId;
    const isReviewer =
      permissionsFor(actor.roles).has(Permission.GAME_ID_REVIEW) && actor.sessionMfaVerified;
    if (
      !isOwner &&
      !(isReviewer && file.owner && !(await this.hasConflict(actor.userId, [file.owner], this.db)))
    ) {
      throw AppError.notFound();
    }
    const body = await this.media.readPrivate(mediaId, 'verification_evidence');
    if (!body) throw AppError.notFound();
    return body;
  }

  /** Hourly: open requests past their expiry go back to the status before them. */
  async expireDue(): Promise<number> {
    const now = this.clock.now();
    const due = await this.db
      .select({ id: gameIdVerifications.id })
      .from(gameIdVerifications)
      .where(
        and(
          inArray(gameIdVerifications.status, ['awaiting_player', 'submitted']),
          lte(gameIdVerifications.expiresAt, now),
        ),
      );
    let expired = 0;
    for (const { id } of due) {
      await this.db.transaction(async (tx) => {
        const [v] = await tx
          .select()
          .from(gameIdVerifications)
          .where(eq(gameIdVerifications.id, id))
          .for('update');
        if (!v || !['awaiting_player', 'submitted'].includes(v.status)) return;
        await tx
          .update(gameIdVerifications)
          .set({ status: 'expired' })
          .where(eq(gameIdVerifications.id, id));
        const identity = await this.lockIdentity(v.identityId, tx);
        if (identity.status === 'pending_verification') {
          await this.setStatus(identity, v.previousStatus, null, 'The challenge expired', tx);
        }
        expired++;
      });
    }
    return expired;
  }

  // ── eligibility (O-122) ─────────────────────────────────────────────────────

  requiresVerification(context: VerificationContext): boolean {
    return (VERIFICATION_REQUIRED_CONTEXTS as readonly string[]).includes(context);
  }

  async isVerified(userId: string, executor: DbExecutor = this.db): Promise<boolean> {
    const [row] = await executor
      .select({ id: gameIdentities.id })
      .from(gameIdentities)
      .where(
        and(
          eq(gameIdentities.userId, userId),
          isNull(gameIdentities.supersededAt),
          eq(gameIdentities.status, 'verified'),
        ),
      );
    return !!row;
  }

  /** Throws GAME_ID_VERIFICATION_REQUIRED where O-122 requires a verified Game ID. */
  async assertEligible(
    userId: string,
    context: VerificationContext,
    executor: DbExecutor = this.db,
  ) {
    if (!this.requiresVerification(context)) return;
    if (!(await this.isVerified(userId, executor))) {
      throw new AppError(
        403,
        ErrorCode.GAME_ID_VERIFICATION_REQUIRED,
        'A verified Game ID is required for this',
      );
    }
  }

  /**
   * Whether a verified Game ID of this person was revoked since `since` and the revocation was
   * not overturned on appeal. One of the integrity signals for organizer eligibility (O-114).
   */
  async revokedSince(
    userId: string,
    since: Date,
    executor: DbExecutor = this.db,
  ): Promise<boolean> {
    const revocations = await executor
      .select({ id: gameIdentityEvents.id })
      .from(gameIdentityEvents)
      .innerJoin(gameIdentities, eq(gameIdentities.id, gameIdentityEvents.identityId))
      .where(
        and(
          eq(gameIdentities.userId, userId),
          eq(gameIdentityEvents.toStatus, 'verification_revoked'),
          gt(gameIdentityEvents.createdAt, since),
        ),
      );
    if (!revocations.length) return false;
    const overturned = await executor
      .select({ eventId: gameIdAppeals.eventId })
      .from(gameIdAppeals)
      .where(
        and(
          inArray(
            gameIdAppeals.eventId,
            revocations.map((r) => r.id),
          ),
          eq(gameIdAppeals.status, 'overturned'),
        ),
      );
    return overturned.length < revocations.length;
  }

  // ── internals ──────────────────────────────────────────────────────────────

  private async decide(
    actor: AuthContext,
    id: string,
    to: 'approved' | 'rejected',
    reason: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [v] = await tx
        .select()
        .from(gameIdVerifications)
        .where(eq(gameIdVerifications.id, id))
        .for('update');
      if (!v) throw AppError.notFound('No such verification');
      if (v.userId === actor.userId) {
        throw new AppError(
          403,
          ErrorCode.REVIEWER_CONFLICT,
          'You cannot review your own verification',
        );
      }
      const now = this.clock.now();
      if (!['awaiting_player', 'submitted'].includes(v.status) || v.expiresAt <= now) {
        throw new AppError(409, ErrorCode.VERIFICATION_NOT_OPEN, 'This verification is not open');
      }
      // A recording must be submitted first; a live check happens with the reviewer present.
      if (v.method === 'recording' && v.status !== 'submitted' && to === 'approved') {
        throw new AppError(
          409,
          ErrorCode.VERIFICATION_NOT_OPEN,
          'The recording has not been sent yet',
        );
      }
      await this.assertNoConflict(actor.userId, [v.userId], tx);
      const identity = await this.lockIdentity(v.identityId, tx);
      if (identity.supersededAt) {
        throw new AppError(
          409,
          ErrorCode.VERIFICATION_NOT_OPEN,
          'The player changed their Game ID',
        );
      }
      await tx
        .update(gameIdVerifications)
        .set({ status: to, decidedBy: actor.userId, decidedAt: now, decisionReason: reason })
        .where(eq(gameIdVerifications.id, v.id));
      await this.setStatus(
        identity,
        to === 'approved' ? 'verified' : 'rejected',
        actor.userId,
        reason,
        tx,
      );
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: to === 'approved' ? 'game_id.verified' : 'game_id.rejected',
          targetType: 'game_identity',
          targetId: identity.id,
          metadata: { verificationId: v.id, method: v.method, reason },
        },
        tx,
      );
      await this.notify(
        v.userId,
        to === 'approved'
          ? { type: 'game_id_verified', gameId: identity.gameId }
          : { type: 'game_id_rejected', reason },
        tx,
      );
    });
  }

  /** Changes the status, records the event and keeps the profile mirror in step. */
  private async setStatus(
    identity: Identity,
    to: GameIdentityStatus,
    actorUserId: string | null,
    reason: string | null,
    tx: Tx,
  ): Promise<void> {
    const now = this.clock.now();
    await tx
      .update(gameIdentities)
      .set({
        status: to,
        statusChangedAt: now,
        ...(to === 'verified' ? { verifiedAt: now, verifiedBy: actorUserId } : {}),
      })
      .where(eq(gameIdentities.id, identity.id));
    await tx.insert(gameIdentityEvents).values({
      identityId: identity.id,
      fromStatus: identity.status,
      toStatus: to,
      actorUserId,
      reason,
      createdAt: now,
    });
    if (!identity.supersededAt) {
      await this.mirror(
        identity.playerProfileId,
        to === 'verified' ? { at: now, by: actorUserId } : null,
        tx,
      );
    }
    identity.status = to;
  }

  private async mirror(
    profileId: string,
    verified: { at: Date; by: string | null } | null,
    tx: Tx,
  ): Promise<void> {
    await tx
      .update(playerProfiles)
      .set({ gameIdVerifiedAt: verified?.at ?? null, gameIdVerifiedBy: verified?.by ?? null })
      .where(eq(playerProfiles.id, profileId));
  }

  private async insertIdentity(
    profileId: string,
    userId: string,
    gameId: string,
    status: GameIdentityStatus,
    actorUserId: string,
    reason: string | null,
    tx: Tx,
  ): Promise<void> {
    const now = this.clock.now();
    const [row] = await tx
      .insert(gameIdentities)
      .values({
        playerProfileId: profileId,
        userId,
        gameId,
        gameIdNormalized: normalizeGameId(gameId),
        status,
        createdAt: now,
        statusChangedAt: now,
      })
      .returning({ id: gameIdentities.id });
    await tx.insert(gameIdentityEvents).values({
      identityId: row!.id,
      fromStatus: null,
      toStatus: status,
      actorUserId,
      reason,
      createdAt: now,
    });
  }

  private async current(
    profileId: string,
    executor: DbExecutor,
    lock = false,
  ): Promise<Identity | null> {
    const where = and(
      eq(gameIdentities.playerProfileId, profileId),
      isNull(gameIdentities.supersededAt),
    );
    const [row] = lock
      ? await executor.select().from(gameIdentities).where(where).for('update')
      : await executor.select().from(gameIdentities).where(where);
    return row ?? null;
  }

  private async currentForUser(userId: string, tx: Tx, lock = false): Promise<Identity> {
    const [profile] = await tx
      .select({ id: playerProfiles.id })
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, userId));
    if (!profile)
      throw new AppError(403, ErrorCode.PROFILE_REQUIRED, 'Create your player profile first');
    const identity = await this.current(profile.id, tx, lock);
    if (!identity) throw new AppError(403, ErrorCode.PROFILE_REQUIRED, 'Set your Game ID first');
    return identity;
  }

  private async lockIdentity(id: string, tx: Tx): Promise<Identity> {
    const [row] = await tx
      .select()
      .from(gameIdentities)
      .where(eq(gameIdentities.id, id))
      .for('update');
    if (!row) throw AppError.notFound('No such Game ID');
    return row;
  }

  private async openVerification(identityId: string, tx: Tx): Promise<Verification | null> {
    const [v] = await tx
      .select()
      .from(gameIdVerifications)
      .where(
        and(
          eq(gameIdVerifications.identityId, identityId),
          inArray(gameIdVerifications.status, ['awaiting_player', 'submitted']),
        ),
      )
      .for('update');
    if (!v) return null;
    if (v.expiresAt <= this.clock.now()) return null;
    return v;
  }

  private async cancelOpenVerifications(identityId: string, tx: Tx): Promise<void> {
    await tx
      .update(gameIdVerifications)
      .set({ status: 'cancelled' })
      .where(
        and(
          eq(gameIdVerifications.identityId, identityId),
          inArray(gameIdVerifications.status, ['awaiting_player', 'submitted']),
        ),
      );
  }

  /** The latest rejection or revocation of this identity, if it can still be appealed. */
  private async appealableEvent(identity: Identity, executor: DbExecutor) {
    if (identity.supersededAt) return null;
    if (identity.status !== 'rejected' && identity.status !== 'verification_revoked') return null;
    const [event] = await executor
      .select()
      .from(gameIdentityEvents)
      .where(
        and(
          eq(gameIdentityEvents.identityId, identity.id),
          eq(gameIdentityEvents.toStatus, identity.status),
        ),
      )
      .orderBy(desc(gameIdentityEvents.createdAt))
      .limit(1);
    if (!event) return null;
    if (this.clock.now().getTime() - event.createdAt.getTime() > APPEAL_WINDOW_MS) return null;
    const [already] = await executor
      .select({ id: gameIdAppeals.id })
      .from(gameIdAppeals)
      .where(eq(gameIdAppeals.eventId, event.id));
    return already ? null : event;
  }

  /** The reviewer is one of the people, or is in the same active clan as one of them. */
  private async hasConflict(
    reviewerId: string,
    userIds: string[],
    executor: DbExecutor,
  ): Promise<boolean> {
    if (userIds.includes(reviewerId)) return true;
    const rows = await executor
      .select({ userId: playerProfiles.userId, clanId: clanMemberships.clanId })
      .from(clanMemberships)
      .innerJoin(playerProfiles, eq(playerProfiles.id, clanMemberships.playerId))
      .where(
        and(
          isNull(clanMemberships.leftAt),
          inArray(playerProfiles.userId, [reviewerId, ...userIds]),
        ),
      );
    const mine = rows.find((r) => r.userId === reviewerId)?.clanId;
    return !!mine && rows.some((r) => r.userId !== reviewerId && r.clanId === mine);
  }

  private async assertNoConflict(reviewerId: string, userIds: string[], tx: Tx): Promise<void> {
    if (await this.hasConflict(reviewerId, userIds, tx)) {
      throw new AppError(
        403,
        ErrorCode.REVIEWER_CONFLICT,
        'You have a conflict of interest with this player; another reviewer must decide',
      );
    }
  }

  /** Other identities of this profile, plus other profiles that ever claimed this Game ID. */
  private async priorClaims(identity: Identity, executor: DbExecutor): Promise<number> {
    const rows = await executor
      .select({ id: gameIdentities.id })
      .from(gameIdentities)
      .where(
        and(
          ne(gameIdentities.id, identity.id),
          or(
            eq(gameIdentities.playerProfileId, identity.playerProfileId),
            eq(gameIdentities.gameIdNormalized, identity.gameIdNormalized),
          ),
        ),
      );
    return rows.length;
  }

  private async username(userId: string): Promise<string> {
    const [u] = await this.db
      .select({ username: users.username })
      .from(users)
      .where(eq(users.id, userId));
    return u?.username ?? 'unknown';
  }

  private async notify(userId: string, notice: SecurityNotice, tx: Tx): Promise<void> {
    await this.jobs.enqueue(Jobs.email, { kind: 'security_notice', userId, notice }, { tx });
  }
}

function toEvent(e: typeof gameIdentityEvents.$inferSelect): GameIdentityEvent {
  return { from: e.fromStatus, to: e.toStatus, reason: e.reason, at: e.createdAt.toISOString() };
}

/** Evidence is served only through the authorized route, never the public media route. */
export function evidenceUrl(mediaId: string): string {
  return `/api/v1/verification/evidence/${mediaId}`;
}
