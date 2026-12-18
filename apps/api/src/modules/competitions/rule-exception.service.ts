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
import { and, eq, isNull, or } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { DB, Database, Tx, uniqueViolationConstraint } from '../../db/db.module';
import { competitions, organizerProfiles, ruleExceptions } from '../../db/schema';
import { Permission, permissionsFor } from '../access/permissions';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../identity/session.service';
import { CompetitionNotice, Jobs } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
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
  ) {}

  onModuleInit(): void {
    this.jobs.register(Jobs.ruleExceptionApply, async ({ exceptionId }) => {
      await this.apply(exceptionId);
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
      // Notices first (durable outbox, same transaction), then the change is applied by a job.
      const recipients = [c!.organizerUserId, e.requestedBy, ...staff.map((s) => s.userId)];
      await this.notify(
        tx,
        recipients,
        notice({
          type: 'rule_change_approved',
          competitionName: c!.name,
          slug: c!.slug,
          fromVersion: e.fromVersion,
          toVersion: e.toVersion,
          changedFields: e.changedFields,
          affectedRounds: e.affected,
          affectedParticipants: e.affectedParticipants,
          reason: e.reason,
        }),
      );
      await tx.update(ruleExceptions).set({ notifiedAt: now }).where(eq(ruleExceptions.id, e.id));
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
            notified: new Set(recipients.filter(Boolean)).size,
            reason,
          },
        },
        tx,
      );
    });
    const [item] = await listRuleExceptions(this.db, eq(ruleExceptions.id, exceptionId), 1);
    return item!;
  }

  /** Applies an approved, notified exception once: the new version becomes current. */
  async apply(exceptionId: string): Promise<'applied' | 'nothing_to_do'> {
    return this.db.transaction(async (tx) => {
      const e = await this.lockException(exceptionId, tx);
      if (e.status !== 'approved' || e.appliedAt || !e.notifiedAt) return 'nothing_to_do';
      const [c] = await tx
        .select()
        .from(competitions)
        .where(eq(competitions.id, e.competitionId))
        .for('update');
      if (c!.currentRuleVersionNo !== e.fromVersion) {
        // Cannot happen while the exception is open (other versions are refused); fail loudly.
        throw new Error(
          `Rule exception ${e.id} no longer applies to version ${c!.currentRuleVersionNo}`,
        );
      }
      const rules = e.proposedRules as unknown as CompetitionRules;
      const now = this.clock.now();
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
      await this.audit.record(
        {
          actorUserId: e.decidedBy,
          action: 'competition.rule_exception_applied',
          targetType: 'competition',
          targetId: c!.id,
          metadata: { exceptionId: e.id, versionNo: e.toVersion },
        },
        tx,
      );
      return 'applied';
    });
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
