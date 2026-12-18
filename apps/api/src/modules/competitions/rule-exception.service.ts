import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import {
  CompetitionManageResponse,
  CompetitionRules,
  ErrorCode,
  RuleExceptionItem,
  RuleExceptionQueueResponse,
  RuleExceptionRequestInput,
  ruleExceptionRequestSchema,
} from '@efp/contracts';
import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { DB, Database, Tx, uniqueViolationConstraint } from '../../db/db.module';
import {
  competitions,
  organizerProfiles,
  ruleExceptionNotices,
  ruleExceptions,
  users,
} from '../../db/schema';
import { Permission, permissionsFor } from '../access/permissions';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../identity/session.service';
import { CompetitionNotice, Jobs } from '../jobs/job-definitions';
import { JobContext, JobsService } from '../jobs/jobs.service';
import { competitionNoticeEmail } from '../mail/templates';
import { Mailer } from '../mail/mailer';
import { STEP_UP_TTL_MS } from '../identity/identity.constants';
import { APP_CONFIG, AppConfig } from '../../config/env';
import {
  changedCriticalFields,
  criticalHash,
  engineTier,
  validateRules,
  validateSchedule,
  withRanking,
  workloadKey,
} from './competition-rules';
import { CompetitionService } from './competition.service';
import { EntryService } from './entry.service';
import { listRuleExceptions } from './rule-exception.queries';

type RequestParsed = ReturnType<typeof ruleExceptionRequestSchema.parse>;

/**
 * The versioned rule exception process (P03-03; plan §1.1, §1.3; matrix §4).
 *
 * - Only critical changes after the freeze go through here; non-critical edits stay ordinary
 *   versions without approval.
 * - A request names the rule version it is based on, the proposed rules, the critical fields
 *   that change, the rounds and the people affected, and a reason. One is open at a time.
 * - A platform reviewer, admin or the owner decides, with a reason, and never on a competition
 *   they organize, staff or asked for. Decisions are final and serialized on the request row.
 * - Approval queues the notices first (email outbox, same transaction), then a job applies the
 *   new version: entries learn of the change before it takes effect. Applying is idempotent.
 */
@Injectable()
export class RuleExceptionService implements OnModuleInit {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
    private readonly competitionsSvc: CompetitionService,
    private readonly entriesSvc: EntryService,
    private readonly mailer: Mailer,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  onModuleInit(): void {
    this.jobs.register(Jobs.ruleExceptionApply, async ({ exceptionId }) => {
      await this.apply(exceptionId);
    });
    this.jobs.register(Jobs.ruleNoticeSend, async ({ noticeId }, job) => {
      await this.sendNotice(noticeId, job);
    });
    this.jobs.register(Jobs.ruleExceptionSweep, async () => {
      await this.sweep();
    });
  }

  // ── requests (organizer, competition moderator, admin) ─────────────────────

  async request(
    auth: AuthContext,
    slug: string,
    raw: RuleExceptionRequestInput,
  ): Promise<CompetitionManageResponse> {
    const input: RequestParsed = ruleExceptionRequestSchema.parse(raw);
    const id = await this.db.transaction(async (tx) => {
      const { c, actor, organizer } = await this.competitionsSvc.lockForChange(auth, slug, tx, [
        'organizer',
        'competition_moderator',
        'admin',
      ]);
      this.competitionsSvc.expectNotEnded(c);
      if (!c.rulesFrozenAt) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'The rules are not frozen yet; save a new rule version instead',
        );
      }
      if (c.currentRuleVersionNo !== input.baseVersionNo) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STALE,
          'The rules changed since you loaded them',
        );
      }
      const previous = await this.competitionsSvc.currentRules(c, tx);
      const rules = withRanking(input.rules);
      validateRules(rules, c.entryType, engineTier(c.isOfficial, organizer.tier));
      validateSchedule(
        c.entryType,
        rules,
        c.registrationOpensAt,
        c.registrationClosesAt,
        c.rosterLockAt,
        c.entryCheckInOpensAt,
        c.entryCheckInClosesAt,
        c.confirmedCount,
      );
      const changedFields = changedCriticalFields(previous, rules);
      if (changedFields.length === 0) {
        throw new AppError(422, ErrorCode.COMPETITION_INVALID, 'Nothing critical changes', {
          rules: ['no critical rule changes; save a new rule version instead, no approval needed'],
        });
      }
      let exceptionId: string;
      try {
        const [row] = await tx
          .insert(ruleExceptions)
          .values({
            competitionId: c.id,
            fromVersion: c.currentRuleVersionNo!,
            toVersion: c.currentRuleVersionNo! + 1,
            requestedBy: auth.userId,
            reason: input.reason,
            affected: input.affectedRounds,
            affectedParticipants: input.affectedParticipants,
            entrantsAtRequest: c.confirmedCount,
            proposedRules: rules as unknown as Record<string, unknown>,
            proposedCriticalHash: criticalHash(rules),
            changedFields,
            changelog: input.changelog,
            createdAt: this.clock.now(),
          })
          .returning({ id: ruleExceptions.id });
        exceptionId = row!.id;
      } catch (err) {
        if (uniqueViolationConstraint(err) === 'uq_rule_exception_open') {
          throw new AppError(
            409,
            ErrorCode.RULE_EXCEPTION_OPEN,
            'A rule exception is already open for this competition',
          );
        }
        throw err;
      }
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.rule_exception_requested',
          targetType: 'competition',
          targetId: c.id,
          metadata: {
            actor,
            exceptionId,
            fromVersion: c.currentRuleVersionNo,
            toVersion: c.currentRuleVersionNo! + 1,
            changedFields,
            entrantsAtRequest: c.confirmedCount,
            reason: input.reason,
          },
        },
        tx,
      );
      return c.id;
    });
    return this.competitionsSvc.manageViewById(auth, id);
  }

  async withdraw(
    auth: AuthContext,
    slug: string,
    exceptionId: string,
    reason: string,
  ): Promise<CompetitionManageResponse> {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [
        'organizer',
        'competition_moderator',
        'admin',
      ]);
      const e = await this.lockException(exceptionId, tx);
      if (e.competitionId !== c.id) throw AppError.notFound();
      if (e.status !== 'pending') {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Only a pending request can be withdrawn',
        );
      }
      if (actor === 'competition_moderator' && e.requestedBy !== auth.userId) {
        throw AppError.forbidden(
          'Only the requester, the organizer or an admin can withdraw this request',
        );
      }
      await tx
        .update(ruleExceptions)
        .set({ status: 'withdrawn' })
        .where(eq(ruleExceptions.id, e.id));
      // A lower proposed capacity no longer holds places back.
      await this.entriesSvc.fillFromWaitlist(tx, c.id, auth.userId);
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.rule_exception_withdrawn',
          targetType: 'competition',
          targetId: c.id,
          metadata: { actor, exceptionId: e.id, reason },
        },
        tx,
      );
      return c.id;
    });
    return this.competitionsSvc.manageViewById(auth, id);
  }

  // ── decisions (matrix §4: owner, admin, reviewer; with a reason) ───────────

  /** Open requests: pending, and approved ones still being applied. */
  async queue(): Promise<RuleExceptionQueueResponse> {
    return {
      items: await listRuleExceptions(
        this.db,
        or(
          eq(ruleExceptions.status, 'pending'),
          and(eq(ruleExceptions.status, 'approved'), isNull(ruleExceptions.appliedAt)),
        ),
      ),
    };
  }

  async decide(
    auth: AuthContext,
    exceptionId: string,
    decision: 'approve' | 'reject',
    reason: string,
  ): Promise<RuleExceptionItem> {
    await this.db.transaction(async (tx) => {
      // The request row is the lock that serializes decisions: a second decider waits, then sees
      // the request decided and is refused.
      const e = await this.lockException(exceptionId, tx);
      const [c] = await tx
        .select()
        .from(competitions)
        .where(eq(competitions.id, e.competitionId))
        .for('update');
      if (e.status !== 'pending') {
        throw new AppError(409, ErrorCode.COMPETITION_STATE, `This request is already ${e.status}`);
      }
      const staff = await this.competitionsSvc.activeStaff(c!.id, tx);
      if (
        e.requestedBy === auth.userId ||
        c!.organizerUserId === auth.userId ||
        staff.some((s) => s.userId === auth.userId)
      ) {
        throw new AppError(
          409,
          ErrorCode.REVIEWER_CONFLICT,
          'You cannot decide a request for a competition you organize, staff or asked for',
        );
      }
      const now = this.clock.now();
      const notice = (n: CompetitionNotice) => n;

      if (decision === 'reject') {
        await tx
          .update(ruleExceptions)
          .set({
            status: 'rejected',
            decidedBy: auth.userId,
            decidedAt: now,
            decisionReason: reason,
          })
          .where(eq(ruleExceptions.id, e.id));
        await this.entriesSvc.fillFromWaitlist(tx, c!.id, auth.userId);
        await this.notify(
          tx,
          [c!.organizerUserId, e.requestedBy],
          notice({
            type: 'rule_exception_rejected',
            competitionName: c!.name,
            slug: c!.slug,
            reason,
          }),
        );
        await this.audit.record(
          {
            actorUserId: auth.userId,
            action: 'competition.rule_exception_rejected',
            targetType: 'competition',
            targetId: c!.id,
            metadata: { exceptionId: e.id, reason },
          },
          tx,
        );
        return;
      }

      if (['completed', 'archived', 'cancelled'].includes(c!.status)) {
        throw new AppError(409, ErrorCode.COMPETITION_STATE, `The competition is ${c!.status}`);
      }
      if (c!.currentRuleVersionNo !== e.fromVersion) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STALE,
          'The rules changed since this request was made',
        );
      }
      const [organizer] = await tx
        .select()
        .from(organizerProfiles)
        .where(eq(organizerProfiles.userId, c!.organizerUserId));
      const proposed = e.proposedRules as unknown as CompetitionRules;
      const check = validateRules(
        proposed,
        c!.entryType,
        engineTier(c!.isOfficial, organizer!.tier),
      );
      validateSchedule(
        c!.entryType,
        proposed,
        c!.registrationOpensAt,
        c!.registrationClosesAt,
        c!.rosterLockAt,
        c!.entryCheckInOpensAt,
        c!.entryCheckInClosesAt,
        c!.confirmedCount,
      );
      const previous = await this.competitionsSvc.currentRules(c!, tx);
      let capacityApproved = false;
      if (check.capacityReview === 'required' && workloadKey(proposed) !== workloadKey(previous)) {
        if (!permissionsFor(auth.roles).has(Permission.COMPETITION_CAPACITY_REVIEW)) {
          throw new AppError(
            409,
            ErrorCode.CAPACITY_REVIEW_REQUIRED,
            'This changes the workload of an Official event; only the owner can approve it',
          );
        }
        // Same bar as the owner's capacity approval: a fresh code in this session.
        const fresh =
          auth.stepUpAt !== null && now.getTime() - auth.stepUpAt.getTime() <= STEP_UP_TTL_MS;
        if (!fresh) {
          throw new AppError(
            403,
            ErrorCode.STEP_UP_REQUIRED,
            'Enter a code to confirm this action',
          );
        }
        capacityApproved = true;
      }
      await tx
        .update(ruleExceptions)
        .set({
          status: 'approved',
          decidedBy: auth.userId,
          decidedAt: now,
          decisionReason: reason,
          capacityApproved,
        })
        .where(eq(ruleExceptions.id, e.id));
      // One tracked notice per recipient. The new version takes effect only once every notice is
      // accepted by the mail provider (or waived with a reason): see `apply`.
      const recipients = await this.queueMissingNotices(tx, e.id, c!, e.requestedBy, now);
      await this.jobs.enqueue(Jobs.ruleExceptionApply, { exceptionId: e.id }, { tx });
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.rule_exception_approved',
          targetType: 'competition',
          targetId: c!.id,
          metadata: {
            exceptionId: e.id,
            fromVersion: e.fromVersion,
            toVersion: e.toVersion,
            changedFields: e.changedFields,
            capacityApproved,
            notices: recipients,
            reason,
          },
        },
        tx,
      );
    });
    const [item] = await listRuleExceptions(this.db, eq(ruleExceptions.id, exceptionId), 1);
    return item!;
  }

  /**
   * Applies an approved exception once every notice has been accepted by the mail provider or
   * waived: only then does the new version become current. Until then it does nothing (the last
   * accepted notice, a waiver, a resend or the hourly sweep calls it again). Idempotent.
   */
  async apply(exceptionId: string): Promise<'applied' | 'waiting_for_notices' | 'nothing_to_do'> {
    return this.db.transaction(async (tx) => {
      const e = await this.lockException(exceptionId, tx);
      if (e.status !== 'approved' || e.appliedAt) return 'nothing_to_do';
      // The competition lock serializes this with registrations and staff changes.
      const [c] = await tx
        .select()
        .from(competitions)
        .where(eq(competitions.id, e.competitionId))
        .for('update');
      // Reconcile: anyone who became affected since the approval (a late registration, a new
      // staff member) gets a tracked notice too, and the change waits for it.
      const added = await this.queueMissingNotices(tx, e.id, c!, e.requestedBy, this.clock.now());
      if (added > 0) {
        await this.audit.record(
          {
            actorUserId: null,
            action: 'competition.rule_notices_reconciled',
            targetType: 'competition',
            targetId: c!.id,
            metadata: { exceptionId: e.id, added },
          },
          tx,
        );
        return 'waiting_for_notices';
      }
      const notices = await tx
        .select({ status: ruleExceptionNotices.status })
        .from(ruleExceptionNotices)
        .where(eq(ruleExceptionNotices.exceptionId, e.id));
      if (notices.some((n) => n.status === 'queued' || n.status === 'failed')) {
        return 'waiting_for_notices';
      }
      if (c!.currentRuleVersionNo !== e.fromVersion) {
        // Cannot happen while the exception is open (other versions are refused); fail loudly.
        throw new Error(
          `Rule exception ${e.id} no longer applies to version ${c!.currentRuleVersionNo}`,
        );
      }
      const rules = e.proposedRules as unknown as CompetitionRules;
      const now = this.clock.now();
      // Every affected person has been told (provider accepted, or a recorded waiver).
      await tx.update(ruleExceptions).set({ notifiedAt: now }).where(eq(ruleExceptions.id, e.id));
      await this.competitionsSvc.insertVersion(
        tx,
        c!.id,
        e.toVersion,
        rules,
        e.changelog,
        e.decidedBy!,
        now,
        e.id,
      );
      await tx
        .update(competitions)
        .set({
          currentRuleVersionNo: e.toVersion,
          capacity: rules.capacity,
          waitlistEnabled: rules.registration.waitingList,
          ...(e.capacityApproved
            ? {
                capacityReview: 'approved' as const,
                capacityReviewedBy: e.decidedBy,
                capacityReviewedVersionNo: e.toVersion,
                capacityReviewedWorkload: workloadKey(rules),
              }
            : {}),
          version: c!.version + 1,
          updatedAt: now,
        })
        .where(eq(competitions.id, c!.id));
      await tx.update(ruleExceptions).set({ appliedAt: now }).where(eq(ruleExceptions.id, e.id));
      // A larger capacity (or a waiting list switched on) may free places at once.
      await this.entriesSvc.fillFromWaitlist(tx, c!.id, e.decidedBy);
      await this.audit.record(
        {
          actorUserId: e.decidedBy,
          action: 'competition.rule_exception_applied',
          targetType: 'competition',
          targetId: c!.id,
          metadata: { exceptionId: e.id, versionNo: e.toVersion, notices: notices.length },
        },
        tx,
      );
      return 'applied';
    });
  }

  // ── notices: delivery, failure and recovery ────────────────────────────────

  /**
   * Sends one rule-change notice. Success means the mail provider accepted the message; reading it
   * is never required. Failures are retried by the job queue with back-off; after the last attempt
   * (or at once for an inactive account) the notice is marked failed, which holds the change back
   * until a decider resends or waives it.
   */
  async sendNotice(noticeId: string, job: JobContext): Promise<void> {
    const [row] = await this.db
      .select({ n: ruleExceptionNotices, e: ruleExceptions, c: competitions, u: users })
      .from(ruleExceptionNotices)
      .innerJoin(ruleExceptions, eq(ruleExceptions.id, ruleExceptionNotices.exceptionId))
      .innerJoin(competitions, eq(competitions.id, ruleExceptions.competitionId))
      .innerJoin(users, eq(users.id, ruleExceptionNotices.userId))
      .where(eq(ruleExceptionNotices.id, noticeId));
    if (!row || row.n.status !== 'queued') return;
    const { n, e, c, u } = row;
    if (u.status !== 'active') {
      await this.markFailed(n.id, n.attempts, 'The account is not active');
      return;
    }
    const message = competitionNoticeEmail(
      u.email,
      u.username,
      {
        type: 'rule_change_approved',
        competitionName: c.name,
        slug: c.slug,
        fromVersion: e.fromVersion,
        toVersion: e.toVersion,
        changedFields: e.changedFields,
        affectedRounds: e.affected,
        affectedParticipants: e.affectedParticipants,
        reason: e.reason,
      },
      this.cfg.APP_PUBLIC_URL,
    );
    try {
      await this.mailer.send({
        ...message,
        messageId: `<rule-notice-${n.id}-${n.attempts + 1}@efp.mail>`,
      });
    } catch (err) {
      const error = (err instanceof Error ? err.message : String(err)).slice(0, 300);
      if (job.retryCount >= Jobs.ruleNoticeSend.retryLimit) {
        await this.markFailed(n.id, n.attempts + 1, error);
        return;
      }
      await this.db
        .update(ruleExceptionNotices)
        .set({ attempts: n.attempts + 1, lastError: error })
        .where(and(eq(ruleExceptionNotices.id, n.id), eq(ruleExceptionNotices.status, 'queued')));
      throw err; // retried with back-off
    }
    await this.db.transaction(async (tx) => {
      const updated = await tx
        .update(ruleExceptionNotices)
        .set({
          status: 'accepted',
          attempts: n.attempts + 1,
          acceptedAt: this.clock.now(),
          lastError: null,
        })
        .where(and(eq(ruleExceptionNotices.id, n.id), eq(ruleExceptionNotices.status, 'queued')))
        .returning({ id: ruleExceptionNotices.id });
      if (updated.length)
        await this.jobs.enqueue(Jobs.ruleExceptionApply, { exceptionId: e.id }, { tx });
    });
  }

  private async markFailed(noticeId: string, attempts: number, error: string): Promise<void> {
    await this.db
      .update(ruleExceptionNotices)
      .set({ status: 'failed', attempts, lastError: error, failedAt: this.clock.now() })
      .where(and(eq(ruleExceptionNotices.id, noticeId), eq(ruleExceptionNotices.status, 'queued')));
  }

  /** Recovery: queues every failed notice of an approved exception again. */
  async resendFailedNotices(
    auth: AuthContext,
    exceptionId: string,
    reason: string,
  ): Promise<RuleExceptionItem> {
    await this.db.transaction(async (tx) => {
      const e = await this.lockException(exceptionId, tx);
      if (e.status !== 'approved' || e.appliedAt) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Only an approved change that is not in force yet has notices to resend',
        );
      }
      const failed = await tx
        .update(ruleExceptionNotices)
        .set({ status: 'queued', failedAt: null })
        .where(
          and(
            eq(ruleExceptionNotices.exceptionId, e.id),
            eq(ruleExceptionNotices.status, 'failed'),
          ),
        )
        .returning({ id: ruleExceptionNotices.id });
      if (failed.length === 0)
        throw new AppError(409, ErrorCode.COMPETITION_STATE, 'No notice has failed');
      for (const f of failed)
        await this.jobs.enqueue(Jobs.ruleNoticeSend, { noticeId: f.id }, { tx });
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.rule_notices_resent',
          targetType: 'competition',
          targetId: e.competitionId,
          metadata: { exceptionId: e.id, notices: failed.length, reason },
        },
        tx,
      );
    });
    const [item] = await listRuleExceptions(this.db, eq(ruleExceptions.id, exceptionId), 1);
    return item!;
  }

  /**
   * Recovery: a decider waives one failed notice with a reason (for example a disabled account).
   * Never for the person who requested the change or decided it.
   */
  async waiveNotice(
    auth: AuthContext,
    exceptionId: string,
    noticeId: string,
    reason: string,
  ): Promise<RuleExceptionItem> {
    await this.db.transaction(async (tx) => {
      const e = await this.lockException(exceptionId, tx);
      if (e.status !== 'approved' || e.appliedAt) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Only an approved change that is not in force yet has notices to waive',
        );
      }
      const [c] = await tx.select().from(competitions).where(eq(competitions.id, e.competitionId));
      const staff = await this.competitionsSvc.activeStaff(c!.id, tx);
      if (
        c!.organizerUserId === auth.userId ||
        staff.some((s) => s.userId === auth.userId) ||
        e.requestedBy === auth.userId
      ) {
        throw new AppError(
          409,
          ErrorCode.REVIEWER_CONFLICT,
          'You cannot waive notices for a competition you organize, staff or asked to change',
        );
      }
      const waived = await tx
        .update(ruleExceptionNotices)
        .set({
          status: 'waived',
          waivedBy: auth.userId,
          waivedAt: this.clock.now(),
          waiveReason: reason,
        })
        .where(
          and(
            eq(ruleExceptionNotices.id, noticeId),
            eq(ruleExceptionNotices.exceptionId, e.id),
            eq(ruleExceptionNotices.status, 'failed'),
          ),
        )
        .returning({ userId: ruleExceptionNotices.userId });
      if (waived.length === 0)
        throw new AppError(409, ErrorCode.COMPETITION_STATE, 'Only a failed notice can be waived');
      await this.jobs.enqueue(Jobs.ruleExceptionApply, { exceptionId: e.id }, { tx });
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.rule_notice_waived',
          targetType: 'competition',
          targetId: e.competitionId,
          metadata: { exceptionId: e.id, noticeId, userId: waived[0]!.userId, reason },
        },
        tx,
      );
    });
    const [item] = await listRuleExceptions(this.db, eq(ruleExceptions.id, exceptionId), 1);
    return item!;
  }

  /** Hourly: re-checks every approved exception not in force yet (a lost apply job is harmless). */
  async sweep(): Promise<number> {
    const open = await this.db
      .select({ id: ruleExceptions.id })
      .from(ruleExceptions)
      .where(and(eq(ruleExceptions.status, 'approved'), isNull(ruleExceptions.appliedAt)));
    let applied = 0;
    for (const { id } of open) if ((await this.apply(id)) === 'applied') applied += 1;
    return applied;
  }

  /**
   * Creates a tracked notice (and its send job) for every currently affected person who has none
   * yet: organizer, requester, active staff and every player with an active entry. The unique key
   * (exception, person) prevents duplicates. Returns how many were added.
   */
  private async queueMissingNotices(
    tx: Tx,
    exceptionId: string,
    c: typeof competitions.$inferSelect,
    requestedBy: string | null,
    now: Date,
  ): Promise<number> {
    const staff = await this.competitionsSvc.activeStaff(c.id, tx);
    const recipients = await this.activeRecipients(tx, [
      c.organizerUserId,
      requestedBy,
      ...staff.map((s) => s.userId),
      ...(await this.entriesSvc.activeEntrantUserIds(c.id, tx)),
    ]);
    let added = 0;
    for (const userId of recipients) {
      const [n] = await tx
        .insert(ruleExceptionNotices)
        .values({ exceptionId, userId, createdAt: now })
        .onConflictDoNothing()
        .returning({ id: ruleExceptionNotices.id });
      if (!n) continue;
      await this.jobs.enqueue(Jobs.ruleNoticeSend, { noticeId: n.id }, { tx });
      added += 1;
    }
    return added;
  }

  /** Active accounts among the given users, deduplicated. */
  private async activeRecipients(tx: Tx, userIds: (string | null)[]): Promise<string[]> {
    const ids = [...new Set(userIds.filter((u): u is string => !!u))];
    if (ids.length === 0) return [];
    const rows = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(inArray(users.id, ids), eq(users.status, 'active')));
    return rows.map((r) => r.id).sort();
  }

  // ── helpers ────────────────────────────────────────────────────────────────

  private async lockException(id: string, tx: Tx) {
    const [e] = await tx
      .select()
      .from(ruleExceptions)
      .where(eq(ruleExceptions.id, id))
      .for('update');
    if (!e) throw AppError.notFound();
    return e;
  }

  /**
   * Queues one notice per person (deduplicated). Entrants join the recipients once entries exist
   * (P03-04); until then a frozen competition has organizer, staff and requester to tell.
   */
  private async notify(
    tx: Tx,
    userIds: (string | null)[],
    notice: CompetitionNotice,
  ): Promise<void> {
    for (const userId of new Set(userIds.filter((u): u is string => !!u))) {
      await this.jobs.enqueue(Jobs.email, { kind: 'competition_notice', userId, notice }, { tx });
    }
  }
}
