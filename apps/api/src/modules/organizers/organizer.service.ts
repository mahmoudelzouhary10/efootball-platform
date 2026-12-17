import { Inject, Injectable } from '@nestjs/common';
import {
  Criterion,
  ErrorCode,
  MyOrganizerResponse,
  ORGANIZER_CRITERIA,
  ORGANIZER_POLICY_VERSION,
  OrganizerAdminResponse,
  OrganizerApplicationInput,
  OrganizerApplicationItem,
  OrganizerApproveInput,
} from '@efp/contracts';
import { and, desc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { DB, Database, DbExecutor, Tx, uniqueViolationConstraint } from '../../db/db.module';
import {
  clanMemberships,
  organizerApplications,
  organizerAppeals,
  organizerEvents,
  OrganizerEventAction,
  organizerProfiles,
  playerProfiles,
  policyAcceptances,
  users,
} from '../../db/schema';
import { Permission, permissionsFor } from '../access/permissions';
import { RoleService } from '../access/role.service';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../identity/session.service';
import { Jobs, SecurityNotice } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
import { MfaService } from '../mfa/mfa.service';
import { GameIdentityService } from '../verification/game-identity.service';

const DAY = 24 * 60 * 60 * 1000;
type Profile = typeof organizerProfiles.$inferSelect;

/** Decisions that can be appealed once. */
const APPEALABLE: readonly OrganizerEventAction[] = [
  'application_rejected',
  'suspended',
  'verified_revoked',
  'official_removed',
];

/**
 * Organizer tiers (P02-05; O-114 and O-115 as approved).
 *
 *  - Community: accept the Organizer Integrity Policy, with two-step verification on.
 *  - Verified: apply; every criterion is checked on the server when applying and again when
 *    deciding; a person decides. Free, never automatic. Only the owner may waive account age
 *    or experience, with a written reason; identity, MFA and sanctions can't be waived.
 *  - Official: appointed by the owner only, with step-up, a reason, a verified Game ID and MFA.
 *    Effective at once (see the decision register for why there is no 24-hour wait); the owner
 *    is emailed every time. Removable at once.
 * No tier grants a platform permission: organizer standing never touches `user_roles`.
 */
@Injectable()
export class OrganizerService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
    private readonly mfa: MfaService,
    private readonly identities: GameIdentityService,
    private readonly roles: RoleService,
  ) {}

  // ── the person ─────────────────────────────────────────────────────────────

  async mine(userId: string): Promise<MyOrganizerResponse> {
    const profile = await this.profile(userId, this.db);
    const [application] = await this.db
      .select()
      .from(organizerApplications)
      .where(eq(organizerApplications.userId, userId))
      .orderBy(desc(organizerApplications.createdAt))
      .limit(1);
    const events = await this.db
      .select()
      .from(organizerEvents)
      .where(eq(organizerEvents.userId, userId))
      .orderBy(desc(organizerEvents.createdAt))
      .limit(50);
    const appealable = await this.appealableEvent(userId, this.db);
    const [open] = await this.db
      .select({ id: organizerAppeals.id })
      .from(organizerAppeals)
      .where(and(eq(organizerAppeals.userId, userId), eq(organizerAppeals.status, 'open')));
    return {
      tier: profile?.tier ?? null,
      status: profile?.status ?? null,
      policyVersion: ORGANIZER_POLICY_VERSION,
      policyAccepted: await this.policyAccepted(userId, this.db),
      criteria: await this.criteria(
        userId,
        application?.experience ?? 'external',
        application?.evidence.length ?? 0,
        this.db,
      ),
      application: application
        ? {
            id: application.id,
            status: application.status,
            createdAt: application.createdAt.toISOString(),
            decisionReason: application.decisionReason,
          }
        : null,
      appealable: appealable
        ? { kind: appealable.action, at: appealable.createdAt.toISOString() }
        : null,
      appealOpen: !!open,
      history: events.map((e) => ({
        action: e.action,
        reason: e.reason,
        at: e.createdAt.toISOString(),
      })),
    };
  }

  /** Accepting the current policy makes the person a Community organizer (MFA required). */
  async acceptPolicy(auth: AuthContext): Promise<void> {
    if (!auth.mfaEnabled) {
      throw new AppError(
        403,
        ErrorCode.MFA_ENROLLMENT_REQUIRED,
        'Turn on two-step verification first',
      );
    }
    await this.db.transaction(async (tx) => {
      const now = this.clock.now();
      await tx
        .insert(policyAcceptances)
        .values({
          userId: auth.userId,
          policy: 'organizer_integrity',
          version: ORGANIZER_POLICY_VERSION,
          acceptedAt: now,
        })
        .onConflictDoNothing();
      await this.event(
        auth.userId,
        'policy_accepted',
        auth.userId,
        `Version ${ORGANIZER_POLICY_VERSION}`,
        tx,
      );
      const created = await tx
        .insert(organizerProfiles)
        .values({ userId: auth.userId, tier: 'community', tierSince: now, createdAt: now })
        .onConflictDoNothing()
        .returning({ userId: organizerProfiles.userId });
      if (created.length) await this.event(auth.userId, 'community_joined', auth.userId, null, tx);
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'organizer.policy_accepted',
          targetType: 'user',
          targetId: auth.userId,
          metadata: { version: ORGANIZER_POLICY_VERSION },
        },
        tx,
      );
    });
  }

  async apply(auth: AuthContext, input: OrganizerApplicationInput): Promise<string> {
    if (input.experience === 'platform') {
      // Needs completed competitions, which exist from Phase 03 (criteria fixed in contracts).
      throw new AppError(
        409,
        ErrorCode.NOT_AVAILABLE_YET,
        'Platform experience counts once competitions launch',
      );
    }
    return this.db.transaction(async (tx) => {
      const profile = await this.profile(auth.userId, tx, true);
      if (!profile)
        throw new AppError(
          403,
          ErrorCode.ORGANIZER_POLICY_REQUIRED,
          'Accept the Organizer Integrity Policy first',
        );
      if (profile.tier !== 'community' || profile.status !== 'active') {
        throw new AppError(
          409,
          ErrorCode.ORGANIZER_STATE,
          'Only an active Community organizer can apply',
        );
      }
      const [last] = await tx
        .select()
        .from(organizerApplications)
        .where(
          and(
            eq(organizerApplications.userId, auth.userId),
            eq(organizerApplications.status, 'rejected'),
          ),
        )
        .orderBy(desc(organizerApplications.decidedAt))
        .limit(1);
      if (
        last?.decidedAt &&
        this.clock.now().getTime() - last.decidedAt.getTime() <
          ORGANIZER_CRITERIA.reapplyAfterDays * DAY
      ) {
        throw new AppError(
          409,
          ErrorCode.ORGANIZER_REAPPLY_WAIT,
          `You can apply again ${ORGANIZER_CRITERIA.reapplyAfterDays} days after a rejection`,
        );
      }
      // Non-waivable criteria must hold to apply; account age and experience are judged by the
      // reviewer (the owner may waive them).
      const criteria = await this.criteria(
        auth.userId,
        input.experience,
        input.evidence.length,
        tx,
      );
      this.assertMet(criteria, { accountAge: true, experience: true });
      try {
        const [row] = await tx
          .insert(organizerApplications)
          .values({
            userId: auth.userId,
            experience: input.experience,
            evidence: input.evidence,
            statement: input.statement,
            policyVersion: ORGANIZER_POLICY_VERSION,
            createdAt: this.clock.now(),
          })
          .returning({ id: organizerApplications.id });
        await this.audit.record(
          {
            actorUserId: auth.userId,
            action: 'organizer.applied',
            targetType: 'user',
            targetId: auth.userId,
            metadata: { applicationId: row!.id, evidenceItems: input.evidence.length },
          },
          tx,
        );
        return row!.id;
      } catch (err) {
        if (uniqueViolationConstraint(err) === 'uq_org_app_pending') {
          throw new AppError(
            409,
            ErrorCode.ORGANIZER_APPLICATION_OPEN,
            'Your application is already being reviewed',
          );
        }
        throw err;
      }
    });
  }

  async withdraw(auth: AuthContext): Promise<void> {
    const rows = await this.db
      .update(organizerApplications)
      .set({ status: 'withdrawn' })
      .where(
        and(
          eq(organizerApplications.userId, auth.userId),
          eq(organizerApplications.status, 'pending'),
        ),
      )
      .returning({ id: organizerApplications.id });
    if (!rows.length) throw new AppError(409, ErrorCode.ORGANIZER_STATE, 'No application is open');
  }

  async appeal(auth: AuthContext, statement: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const event = await this.appealableEvent(auth.userId, tx);
      if (!event)
        throw new AppError(409, ErrorCode.APPEAL_NOT_ALLOWED, 'There is no decision to appeal');
      await tx.insert(organizerAppeals).values({
        userId: auth.userId,
        eventId: event.id,
        originalDecidedBy: event.actorUserId,
        statement,
        createdAt: this.clock.now(),
      });
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'organizer.appealed',
          targetType: 'user',
          targetId: auth.userId,
          metadata: { eventId: event.id },
        },
        tx,
      );
    });
  }

  // ── reviewers ──────────────────────────────────────────────────────────────

  async admin(actor: AuthContext): Promise<OrganizerAdminResponse> {
    const apps = await this.db
      .select({ a: organizerApplications, username: users.username })
      .from(organizerApplications)
      .innerJoin(users, eq(users.id, organizerApplications.userId))
      .orderBy(desc(organizerApplications.createdAt))
      .limit(100);
    const applications: OrganizerApplicationItem[] = [];
    for (const { a, username } of apps) {
      applications.push({
        id: a.id,
        username,
        status: a.status,
        experience: a.experience,
        evidence: a.evidence,
        statement: a.statement,
        createdAt: a.createdAt.toISOString(),
        criteria: await this.criteria(a.userId, a.experience, a.evidence.length, this.db),
        decidedBy: a.decidedBy ? await this.username(a.decidedBy) : null,
        decisionReason: a.decisionReason,
        exceptions: a.exceptions ?? null,
        conflictOfInterest: await this.hasConflict(actor.userId, a.userId, this.db),
      });
    }
    const orgs = await this.db
      .select({ p: organizerProfiles, username: users.username })
      .from(organizerProfiles)
      .innerJoin(users, eq(users.id, organizerProfiles.userId))
      .orderBy(desc(organizerProfiles.tierSince))
      .limit(200);
    const appealRows = await this.db
      .select({ ap: organizerAppeals, username: users.username, ev: organizerEvents })
      .from(organizerAppeals)
      .innerJoin(users, eq(users.id, organizerAppeals.userId))
      .innerJoin(organizerEvents, eq(organizerEvents.id, organizerAppeals.eventId))
      .where(eq(organizerAppeals.status, 'open'))
      .orderBy(organizerAppeals.createdAt);
    const appeals = [];
    for (const { ap, username, ev } of appealRows) {
      appeals.push({
        id: ap.id,
        username,
        kind: ev.action,
        statement: ap.statement,
        createdAt: ap.createdAt.toISOString(),
        decidedBy: ap.originalDecidedBy ? await this.username(ap.originalDecidedBy) : null,
        decisionReason: ev.reason,
        conflictOfInterest:
          ap.originalDecidedBy === actor.userId ||
          (await this.hasConflict(actor.userId, ap.userId, this.db)),
      });
    }
    return {
      applications,
      organizers: orgs.map(({ p, username }) => ({
        username,
        tier: p.tier,
        status: p.status,
        since: p.tierSince.toISOString(),
      })),
      appeals,
    };
  }

  async approve(actor: AuthContext, id: string, input: OrganizerApproveInput): Promise<void> {
    const exceptions =
      input.exceptions && (input.exceptions.accountAge || input.exceptions.experience)
        ? input.exceptions
        : null;
    if (exceptions && !permissionsFor(actor.roles).has(Permission.ORGANIZER_OFFICIAL_APPOINT)) {
      throw AppError.forbidden('Only the owner can grant exceptions');
    }
    await this.db.transaction(async (tx) => {
      const app = await this.lockPending(actor, id, tx);
      // Checked again now: anything may have changed since the application.
      const criteria = await this.criteria(app.userId, app.experience, app.evidence.length, tx);
      this.assertMet(criteria, {
        accountAge: !!exceptions?.accountAge,
        experience: !!exceptions?.experience,
      });
      const profile = await this.profile(app.userId, tx, true);
      if (!profile || profile.tier !== 'community' || profile.status !== 'active') {
        throw new AppError(
          409,
          ErrorCode.ORGANIZER_STATE,
          'The applicant is no longer an active Community organizer',
        );
      }
      const now = this.clock.now();
      await tx
        .update(organizerApplications)
        .set({
          status: 'approved',
          decidedBy: actor.userId,
          decidedAt: now,
          decisionReason: input.reason,
          exceptions,
        })
        .where(eq(organizerApplications.id, app.id));
      await tx
        .update(organizerProfiles)
        .set({ tier: 'verified', tierSince: now, verifiedAt: now })
        .where(eq(organizerProfiles.userId, app.userId));
      await this.event(app.userId, 'verified_approved', actor.userId, input.reason, tx);
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'organizer.verified_approved',
          targetType: 'user',
          targetId: app.userId,
          metadata: { applicationId: app.id, reason: input.reason, exceptions },
        },
        tx,
      );
      await this.notify(
        app.userId,
        { type: 'organizer_decision', decision: 'verified_approved', reason: input.reason },
        tx,
      );
    });
  }

  async reject(actor: AuthContext, id: string, reason: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const app = await this.lockPending(actor, id, tx);
      await tx
        .update(organizerApplications)
        .set({
          status: 'rejected',
          decidedBy: actor.userId,
          decidedAt: this.clock.now(),
          decisionReason: reason,
        })
        .where(eq(organizerApplications.id, app.id));
      await this.event(app.userId, 'application_rejected', actor.userId, reason, tx);
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'organizer.application_rejected',
          targetType: 'user',
          targetId: app.userId,
          metadata: { applicationId: app.id, reason },
        },
        tx,
      );
      await this.notify(
        app.userId,
        { type: 'organizer_decision', decision: 'application_rejected', reason },
        tx,
      );
    });
  }

  /** Suspend: can't organize new competitions; running ones continue under staff oversight (P03). */
  async suspend(actor: AuthContext, username: string, reason: string): Promise<void> {
    await this.changeStanding(actor, username, reason, 'suspended', (p) => {
      if (p.status !== 'active') throw stateError('Already suspended');
      return { status: 'suspended' };
    });
  }

  async reinstate(actor: AuthContext, username: string, reason: string): Promise<void> {
    await this.changeStanding(actor, username, reason, 'reinstated', (p) => {
      if (p.status !== 'suspended') throw stateError('Not suspended');
      return { status: 'active' };
    });
  }

  /** Verified (or Official) back to Community. */
  async revokeVerified(actor: AuthContext, username: string, reason: string): Promise<void> {
    await this.changeStanding(actor, username, reason, 'verified_revoked', (p) => {
      if (p.tier === 'community') throw stateError('Not a Verified organizer');
      return { tier: 'community', verifiedAt: null, tierSince: this.clock.now() };
    });
  }

  /** Owner only, step-up, reason, verified Game ID and MFA. Effective at once. */
  async appointOfficial(actor: AuthContext, username: string, reason: string): Promise<void> {
    if (!permissionsFor(actor.roles).has(Permission.ORGANIZER_OFFICIAL_APPOINT)) {
      throw AppError.forbidden('Only the owner can appoint Official Organizers');
    }
    await this.db.transaction(async (tx) => {
      const target = await this.userByName(username, tx);
      if (target.id === actor.userId) {
        throw new AppError(400, ErrorCode.CANNOT_TARGET_SELF, 'You cannot appoint yourself');
      }
      const criteria = await this.criteria(target.id, 'external', 0, tx);
      // Identity, MFA, policy and a clean record are required; experience is the owner's call.
      this.assertMet(criteria, { accountAge: true, experience: true });
      const profile = await this.profile(target.id, tx, true);
      if (!profile)
        throw new AppError(
          403,
          ErrorCode.ORGANIZER_POLICY_REQUIRED,
          'They must accept the Organizer Integrity Policy first',
        );
      if (profile.tier === 'official') throw stateError('Already an Official Organizer');
      if (profile.status !== 'active')
        throw stateError('A suspended organizer cannot be appointed');
      const now = this.clock.now();
      await tx
        .update(organizerProfiles)
        .set({ tier: 'official', tierSince: now })
        .where(eq(organizerProfiles.userId, target.id));
      await this.event(target.id, 'official_appointed', actor.userId, reason, tx);
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'organizer.official_appointed',
          targetType: 'user',
          targetId: target.id,
          metadata: { reason },
        },
        tx,
      );
      await this.notify(
        target.id,
        { type: 'organizer_decision', decision: 'official_appointed', reason },
        tx,
      );
      // Compensating control for an immediate appointment: the owner hears of every one.
      await this.roles.notifyOwner(
        { type: 'official_organizer_appointed', targetUsername: target.username, reason },
        tx,
      );
    });
  }

  async removeOfficial(actor: AuthContext, username: string, reason: string): Promise<void> {
    if (!permissionsFor(actor.roles).has(Permission.ORGANIZER_OFFICIAL_APPOINT)) {
      throw AppError.forbidden('Only the owner can remove Official Organizers');
    }
    await this.changeStanding(actor, username, reason, 'official_removed', (p) => {
      if (p.tier !== 'official') throw stateError('Not an Official Organizer');
      return { tier: p.verifiedAt ? 'verified' : 'community', tierSince: this.clock.now() };
    });
  }

  async decideAppeal(
    actor: AuthContext,
    appealId: string,
    outcome: 'upheld' | 'overturned',
    reason: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [ap] = await tx
        .select()
        .from(organizerAppeals)
        .where(eq(organizerAppeals.id, appealId))
        .for('update');
      if (!ap) throw AppError.notFound('No such appeal');
      if (ap.status !== 'open') throw stateError('This appeal is decided');
      if (ap.originalDecidedBy === actor.userId) {
        throw new AppError(
          403,
          ErrorCode.REVIEWER_CONFLICT,
          'Someone else must decide an appeal of your decision',
        );
      }
      await this.assertNoConflict(actor.userId, ap.userId, tx);
      const [ev] = await tx
        .select()
        .from(organizerEvents)
        .where(eq(organizerEvents.id, ap.eventId));
      if (
        outcome === 'overturned' &&
        ev?.action === 'official_removed' &&
        !permissionsFor(actor.roles).has(Permission.ORGANIZER_OFFICIAL_APPOINT)
      ) {
        throw AppError.forbidden('Only the owner can restore Official status');
      }
      const now = this.clock.now();
      await tx
        .update(organizerAppeals)
        .set({ status: outcome, decidedBy: actor.userId, decidedAt: now, decisionReason: reason })
        .where(eq(organizerAppeals.id, ap.id));
      if (outcome === 'overturned' && ev) {
        await this.undo(ap.userId, ev.action, tx);
        await this.event(ap.userId, 'appeal_overturned', actor.userId, reason, tx);
      }
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: 'organizer.appeal_decided',
          targetType: 'user',
          targetId: ap.userId,
          metadata: { appealId: ap.id, outcome, reason },
        },
        tx,
      );
      await this.notify(
        ap.userId,
        { type: 'organizer_decision', decision: `appeal_${outcome}`, reason },
        tx,
      );
    });
  }

  // ── for other modules ──────────────────────────────────────────────────────

  /** The organizer's tier if active, else null. Used by competitions from Phase 03. */
  async activeTier(userId: string, executor: DbExecutor = this.db) {
    const p = await this.profile(userId, executor);
    return p && p.status === 'active' ? p.tier : null;
  }

  // ── internals ──────────────────────────────────────────────────────────────

  /** Every O-114 criterion for a person, with whether the owner may waive it. */
  async criteria(
    userId: string,
    experience: 'external' | 'platform',
    evidenceItems: number,
    executor: DbExecutor,
  ): Promise<Criterion[]> {
    const [user] = await executor.select().from(users).where(eq(users.id, userId));
    const now = this.clock.now();
    const ageDays = user ? Math.floor((now.getTime() - user.createdAt.getTime()) / DAY) : 0;
    const since = new Date(now.getTime() - ORGANIZER_CRITERIA.cleanHistoryMonths * 30 * DAY);
    const profile = await this.profile(userId, executor);
    const recentRevocation = await executor
      .select({ id: organizerEvents.id })
      .from(organizerEvents)
      .where(
        and(
          eq(organizerEvents.userId, userId),
          eq(organizerEvents.action, 'verified_revoked'),
          gt(organizerEvents.createdAt, since),
        ),
      );
    const gameIdRevoked = await this.identities.revokedSince(userId, since, executor);
    const clean =
      !!user &&
      user.status === 'active' &&
      profile?.status !== 'suspended' &&
      !recentRevocation.length &&
      !gameIdRevoked;
    const enoughExperience =
      experience === 'external' && evidenceItems >= ORGANIZER_CRITERIA.minExternalCompetitions;
    return [
      {
        key: 'gameIdVerified',
        met: await this.identities.isVerified(userId, executor),
        waivable: false,
        detail: null,
      },
      {
        key: 'mfa',
        met: await this.mfa.isEnabled(userId, executor),
        waivable: false,
        detail: null,
      },
      {
        key: 'policy',
        met: await this.policyAccepted(userId, executor),
        waivable: false,
        detail: ORGANIZER_POLICY_VERSION,
      },
      {
        key: 'cleanHistory',
        met: clean,
        waivable: false,
        detail: `${ORGANIZER_CRITERIA.cleanHistoryMonths} months`,
      },
      {
        key: 'accountAge',
        met: ageDays >= ORGANIZER_CRITERIA.minAccountAgeDays,
        waivable: true,
        detail: `${ageDays} days`,
      },
      {
        key: 'experience',
        met: enoughExperience,
        waivable: true,
        detail: `${evidenceItems} competitions`,
      },
    ];
  }

  private assertMet(
    criteria: Criterion[],
    waived: { accountAge: boolean; experience: boolean },
  ): void {
    const missing = criteria.filter(
      (c) => !c.met && !(c.waivable && waived[c.key as 'accountAge' | 'experience']),
    );
    if (missing.length) {
      throw new AppError(
        422,
        ErrorCode.ORGANIZER_NOT_ELIGIBLE,
        'Not every criterion is met',
        Object.fromEntries(missing.map((c) => [c.key, ['not_met']])),
      );
    }
  }

  private async changeStanding(
    actor: AuthContext,
    username: string,
    reason: string,
    action: OrganizerEventAction,
    change: (p: Profile) => Partial<Profile>,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const target = await this.userByName(username, tx);
      if (target.id === actor.userId)
        throw new AppError(400, ErrorCode.CANNOT_TARGET_SELF, 'Not on your own standing');
      await this.assertNoConflict(actor.userId, target.id, tx);
      const profile = await this.profile(target.id, tx, true);
      if (!profile) throw AppError.notFound('Not an organizer');
      if (
        profile.tier === 'official' &&
        action !== 'official_removed' &&
        !permissionsFor(actor.roles).has(Permission.ORGANIZER_OFFICIAL_APPOINT)
      ) {
        throw AppError.forbidden('Only the owner can change an Official Organizer');
      }
      await tx
        .update(organizerProfiles)
        .set(change(profile))
        .where(eq(organizerProfiles.userId, target.id));
      await this.event(target.id, action, actor.userId, reason, tx);
      await this.audit.record(
        {
          actorUserId: actor.userId,
          action: `organizer.${action}`,
          targetType: 'user',
          targetId: target.id,
          metadata: { reason },
        },
        tx,
      );
      await this.notify(target.id, { type: 'organizer_decision', decision: action, reason }, tx);
    });
  }

  /** Reverses an overturned decision. */
  private async undo(userId: string, action: OrganizerEventAction, tx: Tx): Promise<void> {
    const now = this.clock.now();
    if (action === 'suspended') {
      await tx
        .update(organizerProfiles)
        .set({ status: 'active' })
        .where(eq(organizerProfiles.userId, userId));
    } else if (action === 'verified_revoked') {
      await tx
        .update(organizerProfiles)
        .set({ tier: 'verified', verifiedAt: now, tierSince: now })
        .where(eq(organizerProfiles.userId, userId));
    } else if (action === 'official_removed') {
      await tx
        .update(organizerProfiles)
        .set({ tier: 'official', tierSince: now })
        .where(eq(organizerProfiles.userId, userId));
    }
    // application_rejected: overturning lets the person apply again at once (no tier change).
  }

  private async lockPending(actor: AuthContext, id: string, tx: Tx) {
    const [app] = await tx
      .select()
      .from(organizerApplications)
      .where(eq(organizerApplications.id, id))
      .for('update');
    if (!app) throw AppError.notFound('No such application');
    if (app.userId === actor.userId)
      throw new AppError(
        403,
        ErrorCode.REVIEWER_CONFLICT,
        'You cannot decide your own application',
      );
    if (app.status !== 'pending') throw stateError('This application is decided');
    await this.assertNoConflict(actor.userId, app.userId, tx);
    return app;
  }

  /**
   * The latest appealable decision that is still in effect (a lifted suspension or a later
   * approval makes the earlier decision moot), within the appeal window, not yet appealed.
   */
  private async appealableEvent(userId: string, executor: DbExecutor) {
    const profile = await this.profile(userId, executor);
    const [latestApp] = await executor
      .select({ status: organizerApplications.status })
      .from(organizerApplications)
      .where(eq(organizerApplications.userId, userId))
      .orderBy(desc(organizerApplications.createdAt))
      .limit(1);
    const inEffect: Record<string, boolean> = {
      suspended: profile?.status === 'suspended',
      verified_revoked: profile?.tier === 'community',
      official_removed: !!profile && profile.tier !== 'official',
      application_rejected: latestApp?.status === 'rejected',
    };
    const events = await executor
      .select()
      .from(organizerEvents)
      .where(
        and(eq(organizerEvents.userId, userId), inArray(organizerEvents.action, [...APPEALABLE])),
      )
      .orderBy(desc(organizerEvents.createdAt))
      .limit(10);
    const ev = events.find((e) => inEffect[e.action]);
    if (!ev) return null;
    if (
      this.clock.now().getTime() - ev.createdAt.getTime() >
      ORGANIZER_CRITERIA.appealWithinDays * DAY
    )
      return null;
    const [done] = await executor
      .select({ id: organizerAppeals.id })
      .from(organizerAppeals)
      .where(eq(organizerAppeals.eventId, ev.id));
    return done ? null : ev;
  }

  private async hasConflict(
    reviewerId: string,
    userId: string,
    executor: DbExecutor,
  ): Promise<boolean> {
    if (reviewerId === userId) return true;
    const rows = await executor
      .select({ userId: playerProfiles.userId, clanId: clanMemberships.clanId })
      .from(clanMemberships)
      .innerJoin(playerProfiles, eq(playerProfiles.id, clanMemberships.playerId))
      .where(
        and(isNull(clanMemberships.leftAt), inArray(playerProfiles.userId, [reviewerId, userId])),
      );
    const mine = rows.find((r) => r.userId === reviewerId)?.clanId;
    return !!mine && rows.some((r) => r.userId === userId && r.clanId === mine);
  }

  private async assertNoConflict(reviewerId: string, userId: string, tx: Tx): Promise<void> {
    if (await this.hasConflict(reviewerId, userId, tx)) {
      throw new AppError(
        403,
        ErrorCode.REVIEWER_CONFLICT,
        'You have a conflict of interest; another reviewer must decide',
      );
    }
  }

  private async profile(
    userId: string,
    executor: DbExecutor,
    lock = false,
  ): Promise<Profile | null> {
    const where = eq(organizerProfiles.userId, userId);
    const [row] = lock
      ? await executor.select().from(organizerProfiles).where(where).for('update')
      : await executor.select().from(organizerProfiles).where(where);
    return row ?? null;
  }

  private async policyAccepted(userId: string, executor: DbExecutor): Promise<boolean> {
    const [row] = await executor
      .select({ v: policyAcceptances.version })
      .from(policyAcceptances)
      .where(
        and(
          eq(policyAcceptances.userId, userId),
          eq(policyAcceptances.policy, 'organizer_integrity'),
          eq(policyAcceptances.version, ORGANIZER_POLICY_VERSION),
        ),
      );
    return !!row;
  }

  private async event(
    userId: string,
    action: OrganizerEventAction,
    actorUserId: string | null,
    reason: string | null,
    tx: Tx,
  ) {
    await tx
      .insert(organizerEvents)
      .values({ userId, action, actorUserId, reason, createdAt: this.clock.now() });
  }

  private async userByName(username: string, executor: DbExecutor) {
    const [u] = await executor.select().from(users).where(eq(users.username, username));
    if (!u) throw AppError.notFound(`No user named ${username}`);
    return u;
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

function stateError(detail: string): AppError {
  return new AppError(409, ErrorCode.ORGANIZER_STATE, detail);
}
