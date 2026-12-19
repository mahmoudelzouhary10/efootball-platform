import { Inject, Injectable } from '@nestjs/common';
import {
  AppointCompetitionStaffInput,
  appointCompetitionStaffSchema,
  CompetitionListResponse,
  CompetitionManageResponse,
  CompetitionPreviewResponse,
  CompetitionResponse,
  CompetitionRules,
  CompetitionSummary,
  CreateCompetitionInput,
  createCompetitionSchema,
  ErrorCode,
  NewRuleVersionInput,
  newRuleVersionSchema,
  UpdateCompetitionInput,
} from '@efp/contracts';
import { and, asc, desc, eq, inArray, isNotNull, isNull, notInArray, or, sql } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { DB, Database, DbExecutor, Tx, uniqueViolationConstraint } from '../../db/db.module';
import {
  competitionRuleVersions,
  competitions,
  competitionStaff,
  CompetitionStatusValue,
  entries,
  playerProfiles,
  organizerProfiles,
  ruleExceptions,
  users,
} from '../../db/schema';
import { Permission, permissionsFor } from '../access/permissions';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../identity/session.service';
import {
  criticalHash,
  engineTier,
  ParsedRules,
  validateRules,
  validateSchedule,
  withRanking,
  workloadKey,
} from './competition-rules';
import { listRuleExceptions } from './rule-exception.queries';

type Competition = typeof competitions.$inferSelect;
type Organizer = typeof organizerProfiles.$inferSelect;
type StaffRow = typeof competitionStaff.$inferSelect;
type CreateParsed = ReturnType<typeof createCompetitionSchema.parse>;
type VersionParsed = ReturnType<typeof newRuleVersionSchema.parse>;
type StaffParsed = ReturnType<typeof appointCompetitionStaffSchema.parse>;

/** Who is acting on a competition, in the order that decides what they may do. */
type Actor = 'organizer' | 'competition_moderator' | 'referee' | 'admin';

/** States in which nothing about the competition may change any more. */
const ENDED: CompetitionStatusValue[] = ['completed', 'archived', 'cancelled'];

/** Registration has opened and the competition has not ended (plan §2.1). */
const ACTIVE: CompetitionStatusValue[] = [
  'registration_open',
  'registration_closed',
  'entry_check_in',
  'seeding',
  'drawn',
  'in_progress',
  'paused',
];

/**
 * Competitions (Phase 03, P03-02; plan §1–§3 and §13.1).
 *
 * - Organizers create and run their own competitions; competition moderators run them within
 *   their scope; platform admins (COMPETITION_MANAGE, MFA session) can act on any.
 * - Every change re-checks the organizer's current tier, the approved caps (through the
 *   competition engine) and O-122, inside the transaction, with the competition row locked and
 *   its version compared (stale edits are refused).
 * - Rule versions are insert-only and hashed; once frozen (from `registration_open`, P03-04),
 *   critical changes need an approved exception (enforced by the database, offered in P03-03).
 * - P03-02 moves competitions only from `draft` to `published` (or `cancelled`).
 */
@Injectable()
export class CompetitionService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly audit: AuditService,
  ) {}

  // ── reads ──────────────────────────────────────────────────────────────────

  async list(): Promise<CompetitionListResponse> {
    const rows = await this.db
      .select({ c: competitions, organizer: users.username, tier: organizerProfiles.tier })
      .from(competitions)
      .innerJoin(users, eq(users.id, competitions.organizerUserId))
      .innerJoin(organizerProfiles, eq(organizerProfiles.userId, competitions.organizerUserId))
      .where(
        and(
          eq(competitions.visibility, 'public'),
          isNotNull(competitions.publishedAt),
          notInArray(competitions.status, ['draft', 'cancelled']),
        ),
      )
      .orderBy(asc(competitions.registrationOpensAt))
      .limit(100);
    return { items: rows.map((r) => this.summary(r.c, r.organizer, r.tier)) };
  }

  /** Competitions the user organizes or is staff of, newest first. */
  async mine(auth: AuthContext): Promise<CompetitionListResponse> {
    const staffOf = this.db
      .select({ id: competitionStaff.competitionId })
      .from(competitionStaff)
      .where(and(eq(competitionStaff.userId, auth.userId), isNull(competitionStaff.revokedAt)));
    const rows = await this.db
      .select({ c: competitions, organizer: users.username, tier: organizerProfiles.tier })
      .from(competitions)
      .innerJoin(users, eq(users.id, competitions.organizerUserId))
      .innerJoin(organizerProfiles, eq(organizerProfiles.userId, competitions.organizerUserId))
      .where(or(eq(competitions.organizerUserId, auth.userId), inArray(competitions.id, staffOf)))
      .orderBy(desc(competitions.createdAt))
      .limit(200);
    return { items: rows.map((r) => this.summary(r.c, r.organizer, r.tier)) };
  }

  /** Public page. Drafts and competitions cancelled before publishing don't exist publicly. */
  async bySlug(slug: string): Promise<CompetitionResponse> {
    const loaded = await this.load(slug, this.db);
    if (!loaded || loaded.c.publishedAt === null) throw AppError.notFound();
    return this.full(loaded.c, loaded.organizer, this.db);
  }

  async manageView(auth: AuthContext, slug: string): Promise<CompetitionManageResponse> {
    const loaded = await this.load(slug, this.db);
    if (!loaded) throw AppError.notFound();
    const staff = await this.activeStaff(loaded.c.id, this.db);
    const actor = this.actorOf(auth, loaded.c, staff);
    if (!actor) throw AppError.notFound();
    return this.manageResponse(loaded.c, loaded.organizer, staff, actor, this.db);
  }

  // ── changes ────────────────────────────────────────────────────────────────

  /** The wizard's preview: every check of `create` except the unique slug; nothing is written. */
  async preview(
    auth: AuthContext,
    raw: CreateCompetitionInput,
  ): Promise<CompetitionPreviewResponse> {
    const input: CreateParsed = createCompetitionSchema.parse(raw);
    const organizer = await this.activeOrganizer(auth, this.db);
    this.checkTierRights(organizer, input.isOfficial, input.isRated, input.visibility);
    const rules = withRanking(input.rules);
    const check = validateRules(
      rules,
      input.entryType,
      engineTier(input.isOfficial, organizer.tier),
    );
    validateSchedule(
      input.entryType,
      rules,
      new Date(input.registrationOpensAt),
      new Date(input.registrationClosesAt),
      input.rosterLockAt ? new Date(input.rosterLockAt) : null,
      input.entryCheckInOpensAt ? new Date(input.entryCheckInOpensAt) : null,
      input.entryCheckInClosesAt ? new Date(input.entryCheckInClosesAt) : null,
    );
    const p = check.projection;
    return {
      capacityReview: check.capacityReview === 'required' ? 'required' : 'not_needed',
      projection: {
        rounds: p.rounds,
        fixtures: p.fixtures,
        games: p.games,
        maxFixturesPerEntry: p.maxFixturesPerEntry,
      },
    };
  }

  async create(auth: AuthContext, raw: CreateCompetitionInput): Promise<CompetitionManageResponse> {
    const input: CreateParsed = createCompetitionSchema.parse(raw);
    const organizer = await this.activeOrganizer(auth, this.db);
    this.checkTierRights(organizer, input.isOfficial, input.isRated, input.visibility);
    const rules = withRanking(input.rules);
    const check = validateRules(
      rules,
      input.entryType,
      engineTier(input.isOfficial, organizer.tier),
    );
    const opensAt = new Date(input.registrationOpensAt);
    const closesAt = new Date(input.registrationClosesAt);
    const rosterLockAt = input.rosterLockAt ? new Date(input.rosterLockAt) : null;
    const checkInOpensAt = input.entryCheckInOpensAt ? new Date(input.entryCheckInOpensAt) : null;
    const checkInClosesAt = input.entryCheckInClosesAt
      ? new Date(input.entryCheckInClosesAt)
      : null;
    validateSchedule(
      input.entryType,
      rules,
      opensAt,
      closesAt,
      rosterLockAt,
      checkInOpensAt,
      checkInClosesAt,
    );

    const now = this.clock.now();
    try {
      const id = await this.db.transaction(async (tx) => {
        const [c] = await tx
          .insert(competitions)
          .values({
            organizerUserId: auth.userId,
            name: input.name,
            slug: input.slug,
            entryType: input.entryType,
            visibility: input.visibility,
            organizerTierAtCreation: organizer.tier,
            isOfficial: input.isOfficial,
            isRated: input.isRated,
            // O-122: forced on for official and rated competitions.
            requiresVerifiedGameId:
              input.requiresVerifiedGameId || input.isOfficial || input.isRated,
            capacity: rules.capacity,
            capacityReview: check.capacityReview === 'required' ? 'pending' : 'not_needed',
            timezone: input.timezone,
            registrationOpensAt: opensAt,
            registrationClosesAt: closesAt,
            rosterLockAt,
            entryCheckInOpensAt: checkInOpensAt,
            entryCheckInClosesAt: checkInClosesAt,
            waitlistEnabled: rules.registration.waitingList,
            createdAt: now,
            updatedAt: now,
          })
          .returning({ id: competitions.id });
        await this.insertVersion(tx, c!.id, 1, rules, null, auth.userId, now);
        await tx
          .update(competitions)
          .set({ currentRuleVersionNo: 1 })
          .where(eq(competitions.id, c!.id));
        await this.audit.record(
          {
            actorUserId: auth.userId,
            action: 'competition.created',
            targetType: 'competition',
            targetId: c!.id,
            metadata: {
              slug: input.slug,
              entryType: input.entryType,
              tier: organizer.tier,
              isOfficial: input.isOfficial,
              capacity: rules.capacity,
              format: rules.format.type,
            },
          },
          tx,
        );
        return c!.id;
      });
      return this.manageViewById(auth, id);
    } catch (err) {
      if (uniqueViolationConstraint(err) === 'uq_competition_slug') {
        throw new AppError(409, ErrorCode.COMPETITION_SLUG_TAKEN, 'This address is already used');
      }
      throw err;
    }
  }

  async update(
    auth: AuthContext,
    slug: string,
    input: UpdateCompetitionInput,
  ): Promise<CompetitionManageResponse> {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor, organizer } = await this.lockForChange(auth, slug, tx, [
        'organizer',
        'competition_moderator',
        'admin',
      ]);
      this.expectStatus(c, ['draft', 'published', 'registration_closed']);
      this.expectVersion(c, input.version);
      if (c.status === 'registration_closed') {
        // Recovery for a check-in window that passed before check-in opened: only the window may
        // change, and only to a future one (P03-04 check-in fairness).
        const other = Object.keys(input).filter(
          (k) => !['version', 'entryCheckInOpensAt', 'entryCheckInClosesAt'].includes(k),
        );
        if (other.length || !input.entryCheckInOpensAt || !input.entryCheckInClosesAt) {
          throw new AppError(
            409,
            ErrorCode.COMPETITION_STATE,
            'After registration closes only a new check-in window can be published',
          );
        }
        if (new Date(input.entryCheckInOpensAt) < this.clock.now()) {
          throw new AppError(
            422,
            ErrorCode.COMPETITION_INVALID,
            'The new check-in window must be in the future',
            {
              entryCheckInOpensAt: ['must be in the future'],
            },
          );
        }
      }
      const visibility = input.visibility ?? c.visibility;
      this.checkTierRights(organizer, c.isOfficial, c.isRated, visibility);
      const opensAt = input.registrationOpensAt
        ? new Date(input.registrationOpensAt)
        : c.registrationOpensAt;
      const closesAt = input.registrationClosesAt
        ? new Date(input.registrationClosesAt)
        : c.registrationClosesAt;
      const rosterLockAt =
        input.rosterLockAt === undefined
          ? c.rosterLockAt
          : input.rosterLockAt === null
            ? null
            : new Date(input.rosterLockAt);
      const pick = (v: string | null | undefined, current: Date | null) =>
        v === undefined ? current : v === null ? null : new Date(v);
      const checkInOpensAt = pick(input.entryCheckInOpensAt, c.entryCheckInOpensAt);
      const checkInClosesAt = pick(input.entryCheckInClosesAt, c.entryCheckInClosesAt);
      const rules = await this.currentRules(c, tx);
      validateSchedule(
        c.entryType,
        rules,
        opensAt,
        closesAt,
        rosterLockAt,
        checkInOpensAt,
        checkInClosesAt,
      );
      if (c.status === 'published') this.expectFuture(opensAt);
      const now = this.clock.now();
      await tx
        .update(competitions)
        .set({
          name: input.name ?? c.name,
          visibility,
          timezone: input.timezone ?? c.timezone,
          registrationOpensAt: opensAt,
          registrationClosesAt: closesAt,
          rosterLockAt,
          entryCheckInOpensAt: checkInOpensAt,
          entryCheckInClosesAt: checkInClosesAt,
          version: c.version + 1,
          updatedAt: now,
        })
        .where(eq(competitions.id, c.id));
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.updated',
          targetType: 'competition',
          targetId: c.id,
          metadata: { actor, fields: Object.keys(input).filter((k) => k !== 'version') },
        },
        tx,
      );
      return c.id;
    });
    return this.manageViewById(auth, id);
  }

  async newRuleVersion(
    auth: AuthContext,
    slug: string,
    raw: NewRuleVersionInput,
  ): Promise<CompetitionManageResponse> {
    const input: VersionParsed = newRuleVersionSchema.parse(raw);
    const id = await this.db.transaction(async (tx) => {
      const { c, actor, organizer } = await this.lockForChange(auth, slug, tx, [
        'organizer',
        'competition_moderator',
        'admin',
      ]);
      this.expectNotEnded(c);
      await this.expectNoOpenException(c.id, tx);
      if (c.currentRuleVersionNo !== input.baseVersionNo) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STALE,
          'The rules changed since you loaded them',
        );
      }
      const previous = await this.currentRules(c, tx);
      const rules = withRanking(input.rules);
      const check = validateRules(rules, c.entryType, engineTier(c.isOfficial, organizer.tier));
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
      const critical = criticalHash(rules) !== criticalHash(previous);
      if (critical && c.rulesFrozenAt) {
        // The exception process (P03-03) is the only path for critical changes after the freeze.
        throw new AppError(
          409,
          ErrorCode.RULES_FROZEN,
          'Critical rules are frozen; a change needs an approved rule exception',
        );
      }
      // Any change to the workload (capacity, format, games per encounter) voids an earlier
      // capacity approval: the owner approved a specific workload, not a competition.
      const workloadChanged = workloadKey(rules) !== workloadKey(previous);
      let capacityReview = c.capacityReview;
      if (check.capacityReview === 'required' && workloadChanged) {
        if (c.status !== 'draft') {
          throw new AppError(
            409,
            ErrorCode.CAPACITY_REVIEW_REQUIRED,
            'Changing the workload of a published Official event needs a new capacity review',
          );
        }
        capacityReview = 'pending';
      }
      const now = this.clock.now();
      const versionNo = c.currentRuleVersionNo! + 1;
      await this.insertVersion(tx, c.id, versionNo, rules, input.changelog, auth.userId, now);
      await tx
        .update(competitions)
        .set({
          currentRuleVersionNo: versionNo,
          capacity: rules.capacity,
          waitlistEnabled: rules.registration.waitingList,
          capacityReview,
          ...(capacityReview === 'pending'
            ? {
                capacityReviewedBy: null,
                capacityReviewedVersionNo: null,
                capacityReviewedWorkload: null,
              }
            : {}),
          version: c.version + 1,
          updatedAt: now,
        })
        .where(eq(competitions.id, c.id));
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.rules_versioned',
          targetType: 'competition',
          targetId: c.id,
          metadata: { actor, versionNo, critical },
        },
        tx,
      );
      return c.id;
    });
    return this.manageViewById(auth, id);
  }

  /** draft → published (plan §2.1). Re-checks everything against the organizer's current tier. */
  async publish(
    auth: AuthContext,
    slug: string,
    version: number,
  ): Promise<CompetitionManageResponse> {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor, organizer } = await this.lockForChange(auth, slug, tx, [
        'organizer',
        'competition_moderator',
        'admin',
      ]);
      this.expectStatus(c, ['draft']);
      this.expectVersion(c, version);
      if (organizer.status !== 'active') {
        throw new AppError(403, ErrorCode.ORGANIZER_REQUIRED, 'The organizer is suspended');
      }
      this.checkTierRights(organizer, c.isOfficial, c.isRated, c.visibility);
      const rules = await this.currentRules(c, tx);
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
      this.expectFuture(c.registrationOpensAt);
      if (c.capacityReview === 'pending') {
        throw new AppError(
          409,
          ErrorCode.CAPACITY_REVIEW_REQUIRED,
          'The owner must approve this event’s capacity first',
        );
      }
      if (c.capacityReview === 'approved' && c.capacityReviewedWorkload !== workloadKey(rules)) {
        // Defence in depth: an approval only covers the workload that was reviewed.
        throw new AppError(
          409,
          ErrorCode.CAPACITY_REVIEW_REQUIRED,
          'The approved capacity no longer matches the rules; a new review is needed',
        );
      }
      const now = this.clock.now();
      await tx
        .update(competitions)
        .set({ status: 'published', publishedAt: now, version: c.version + 1, updatedAt: now })
        .where(eq(competitions.id, c.id));
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.published',
          targetType: 'competition',
          targetId: c.id,
          metadata: { actor, ruleVersion: c.currentRuleVersionNo },
        },
        tx,
      );
      return c.id;
    });
    return this.manageViewById(auth, id);
  }

  /**
   * published → registration_open, at or after the published opening time (plan §2.1, §13.2).
   * Freezes the critical rules: from now on a critical change needs an approved rule exception.
   * Official competitions must have an independent referee (O-115, plan §3).
   */
  async openRegistration(
    auth: AuthContext,
    slug: string,
    version: number,
  ): Promise<CompetitionManageResponse> {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor, organizer } = await this.lockForChange(auth, slug, tx, [
        'organizer',
        'competition_moderator',
        'admin',
      ]);
      this.expectStatus(c, ['published']);
      this.expectVersion(c, version);
      if (organizer.status !== 'active') {
        throw new AppError(403, ErrorCode.ORGANIZER_REQUIRED, 'The organizer is suspended');
      }
      this.checkTierRights(organizer, c.isOfficial, c.isRated, c.visibility);
      const rules = await this.currentRules(c, tx);
      validateRules(rules, c.entryType, engineTier(c.isOfficial, organizer.tier));
      if (
        c.capacityReview === 'pending' ||
        (c.capacityReview === 'approved' && c.capacityReviewedWorkload !== workloadKey(rules))
      ) {
        throw new AppError(
          409,
          ErrorCode.CAPACITY_REVIEW_REQUIRED,
          'The owner must approve this event’s capacity first',
        );
      }
      await this.expectNoOpenException(c.id, tx);
      const now = this.clock.now();
      if (now < c.registrationOpensAt) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Registration opens at the published time',
        );
      }
      if (now >= c.registrationClosesAt) {
        throw new AppError(409, ErrorCode.COMPETITION_STATE, 'The registration window has passed');
      }
      if (c.isOfficial) {
        const staff = await this.activeStaff(c.id, tx);
        if (!staff.some((s) => s.role === 'referee')) {
          throw new AppError(
            422,
            ErrorCode.COMPETITION_INVALID,
            'An Official competition needs an independent referee',
            {
              staff: ['assign a referee who is not the organizer'],
            },
          );
        }
      }
      await tx
        .update(competitions)
        .set({
          status: 'registration_open',
          rulesFrozenAt: now,
          version: c.version + 1,
          updatedAt: now,
        })
        .where(eq(competitions.id, c.id));
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.registration_opened',
          targetType: 'competition',
          targetId: c.id,
          metadata: {
            actor,
            ruleVersion: c.currentRuleVersionNo,
            criticalHash: criticalHash(rules),
          },
        },
        tx,
      );
      return c.id;
    });
    return this.manageViewById(auth, id);
  }

  async cancel(
    auth: AuthContext,
    slug: string,
    version: number,
    reason: string,
  ): Promise<CompetitionManageResponse> {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.lockForChange(auth, slug, tx, ['organizer', 'admin']);
      this.expectNotEnded(c);
      this.expectVersion(c, version);
      const now = this.clock.now();
      await tx
        .update(competitions)
        .set({
          status: 'cancelled',
          cancelReason: reason,
          pausedFromStatus: null,
          version: c.version + 1,
          updatedAt: now,
        })
        .where(eq(competitions.id, c.id));
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.cancelled',
          targetType: 'competition',
          targetId: c.id,
          metadata: { actor, from: c.status, reason },
        },
        tx,
      );
      return c.id;
    });
    return this.manageViewById(auth, id);
  }

  /**
   * Owner only (route permission + step-up): approves the capacity of exactly the rule version the
   * owner reviewed. A stale version is refused, and the approval is bound to that version's
   * workload, so a later change to capacity, format or games per encounter voids it.
   */
  async approveCapacity(
    auth: AuthContext,
    slug: string,
    ruleVersionNo: number,
    reason: string,
  ): Promise<CompetitionManageResponse> {
    const id = await this.db.transaction(async (tx) => {
      const c = await this.lockRow(slug, tx);
      if (c.capacityReview !== 'pending') {
        throw new AppError(409, ErrorCode.COMPETITION_STATE, 'No capacity review is pending');
      }
      if (c.currentRuleVersionNo !== ruleVersionNo) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STALE,
          'The rules changed since you reviewed them',
        );
      }
      const rules = await this.currentRules(c, tx);
      const workload = workloadKey(rules);
      await tx
        .update(competitions)
        .set({
          capacityReview: 'approved',
          capacityReviewedBy: auth.userId,
          capacityReviewedVersionNo: ruleVersionNo,
          capacityReviewedWorkload: workload,
          version: c.version + 1,
          updatedAt: this.clock.now(),
        })
        .where(eq(competitions.id, c.id));
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.capacity_approved',
          targetType: 'competition',
          targetId: c.id,
          metadata: {
            capacity: rules.capacity,
            gamesPerEncounter: rules.gamesPerEncounter,
            format: rules.format.type,
            ruleVersion: ruleVersionNo,
            reason,
          },
        },
        tx,
      );
      return c.id;
    });
    return this.manageViewById(auth, id);
  }

  async appointStaff(
    auth: AuthContext,
    slug: string,
    raw: AppointCompetitionStaffInput,
  ): Promise<CompetitionManageResponse> {
    const input: StaffParsed = appointCompetitionStaffSchema.parse(raw);
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.lockForChange(auth, slug, tx, [
        'organizer',
        'competition_moderator',
        'admin',
      ]);
      this.expectNotEnded(c);
      if (actor === 'competition_moderator' && input.role === 'competition_moderator') {
        throw AppError.forbidden(
          'A competition moderator cannot appoint another competition moderator',
        );
      }
      if (input.canDecideDisputes && input.role !== 'referee') {
        throw AppError.validation({ canDecideDisputes: ['only a referee can decide disputes'] });
      }
      const [person] = await tx
        .select({ id: users.id, status: users.status })
        .from(users)
        .where(eq(users.username, input.username));
      if (!person || person.status !== 'active')
        throw AppError.notFound('No active account with that username');
      if (person.id === c.organizerUserId) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STAFF_CONFLICT,
          'The organizer cannot also be competition staff',
        );
      }
      // Conflict of interest, the other direction of registration's check: an entrant cannot
      // become staff of the same competition (and roster members and clan officials).
      const [entrant] = await tx
        .select({ id: entries.id })
        .from(entries)
        .innerJoin(playerProfiles, eq(playerProfiles.id, entries.playerProfileId))
        .where(
          and(
            eq(entries.competitionId, c.id),
            eq(playerProfiles.userId, person.id),
            inArray(entries.status, ['pending', 'confirmed', 'waitlisted']),
          ),
        );
      // Clan competitions: a roster member, or a leader or co-leader of an entered clan.
      const [clanSide] = entrant
        ? [entrant]
        : await tx
            .select({ id: entries.id })
            .from(entries)
            .where(
              and(
                eq(entries.competitionId, c.id),
                inArray(entries.status, ['pending', 'confirmed', 'waitlisted']),
                sql`(exists (select 1 from entry_roster_members m join player_profiles pp on pp.id = m.player_profile_id
                       where m.entry_id = ${entries.id} and m.removed_at is null and pp.user_id = ${person.id})
                  or exists (select 1 from clan_memberships cm join player_profiles pp on pp.id = cm.player_id
                       where cm.clan_id = ${entries.clanId} and cm.left_at is null
                         and cm.role in ('leader', 'co_leader') and pp.user_id = ${person.id}))`,
              ),
            )
            .limit(1);
      if (clanSide) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STAFF_CONFLICT,
          'This person is registered in the competition and cannot also be its staff',
        );
      }
      const now = this.clock.now();
      try {
        const [row] = await tx
          .insert(competitionStaff)
          .values({
            competitionId: c.id,
            userId: person.id,
            role: input.role,
            canDecideDisputes: input.canDecideDisputes,
            grantedBy: auth.userId,
            grantedAt: now,
            grantReason: input.reason,
          })
          .returning({ id: competitionStaff.id });
        await this.audit.record(
          {
            actorUserId: auth.userId,
            action: 'competition.staff_appointed',
            targetType: 'competition',
            targetId: c.id,
            metadata: {
              actor,
              staffId: row!.id,
              userId: person.id,
              role: input.role,
              canDecideDisputes: input.canDecideDisputes,
              reason: input.reason,
            },
          },
          tx,
        );
      } catch (err) {
        if (uniqueViolationConstraint(err) === 'uq_competition_staff_active') {
          throw new AppError(
            409,
            ErrorCode.COMPETITION_STAFF_CONFLICT,
            'This person is already staff of this competition',
          );
        }
        throw err;
      }
      return c.id;
    });
    return this.manageViewById(auth, id);
  }

  async revokeStaff(
    auth: AuthContext,
    slug: string,
    staffId: string,
    reason: string,
  ): Promise<CompetitionManageResponse> {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.lockForChange(auth, slug, tx, [
        'organizer',
        'competition_moderator',
        'admin',
      ]);
      const [row] = await tx
        .select()
        .from(competitionStaff)
        .where(
          and(
            eq(competitionStaff.id, staffId),
            eq(competitionStaff.competitionId, c.id),
            isNull(competitionStaff.revokedAt),
          ),
        )
        .for('update');
      if (!row) throw AppError.notFound();
      if (actor === 'competition_moderator' && row.role === 'competition_moderator') {
        throw AppError.forbidden(
          'A competition moderator cannot remove another competition moderator',
        );
      }
      if (row.role === 'referee' && c.isOfficial && ACTIVE.includes(c.status)) {
        // O-115: an active Official competition keeps at least one independent referee.
        const others = (await this.activeStaff(c.id, tx)).filter(
          (s) => s.role === 'referee' && s.id !== row.id,
        );
        if (others.length === 0) {
          throw new AppError(
            409,
            ErrorCode.COMPETITION_STAFF_CONFLICT,
            'An active Official competition needs an independent referee; assign a replacement first',
          );
        }
      }
      await tx
        .update(competitionStaff)
        .set({ revokedAt: this.clock.now(), revokedBy: auth.userId, revokeReason: reason })
        .where(eq(competitionStaff.id, row.id));
      await this.audit.record(
        {
          actorUserId: auth.userId,
          action: 'competition.staff_revoked',
          targetType: 'competition',
          targetId: c.id,
          metadata: { actor, staffId: row.id, userId: row.userId, role: row.role, reason },
        },
        tx,
      );
      return c.id;
    });
    return this.manageViewById(auth, id);
  }

  // ── authorization ──────────────────────────────────────────────────────────

  /**
   * The acting role on this competition. Admins need COMPETITION_MANAGE and an MFA-verified session,
   * like every platform permission. Organizer and staff powers come from the competition itself.
   */
  /** Module-internal (used by RuleExceptionService). */
  actorOf(auth: AuthContext, c: Competition, staff: StaffRow[]): Actor | null {
    if (c.organizerUserId === auth.userId) return 'organizer';
    const mine = staff.find((s) => s.userId === auth.userId);
    if (mine) return mine.role;
    if (
      permissionsFor(auth.roles).has(Permission.COMPETITION_MANAGE) &&
      auth.mfaEnabled &&
      auth.sessionMfaVerified
    ) {
      return 'admin';
    }
    return null;
  }

  /** Locks the competition row and checks that the actor may change it. */
  /** Module-internal (used by RuleExceptionService). */
  async lockForChange(
    auth: AuthContext,
    slug: string,
    tx: Tx,
    allowed: readonly Actor[],
  ): Promise<{ c: Competition; actor: Actor; organizer: Organizer }> {
    const c = await this.lockRow(slug, tx);
    const staff = await this.activeStaff(c.id, tx);
    const actor = this.actorOf(auth, c, staff);
    if (!actor) throw AppError.notFound();
    if (!allowed.includes(actor)) throw AppError.forbidden();
    if (actor !== 'admin' && !auth.mfaEnabled) {
      throw new AppError(
        403,
        ErrorCode.MFA_ENROLLMENT_REQUIRED,
        'Turn on two-step verification to run competitions',
      );
    }
    const [organizer] = await tx
      .select()
      .from(organizerProfiles)
      .where(eq(organizerProfiles.userId, c.organizerUserId))
      .for('share');
    if (actor === 'organizer' && organizer!.status !== 'active') {
      throw new AppError(403, ErrorCode.ORGANIZER_REQUIRED, 'Your organizer status is suspended');
    }
    return { c, actor, organizer: organizer! };
  }

  private async activeOrganizer(auth: AuthContext, executor: DbExecutor): Promise<Organizer> {
    if (!auth.mfaEnabled) {
      throw new AppError(
        403,
        ErrorCode.MFA_ENROLLMENT_REQUIRED,
        'Turn on two-step verification to run competitions',
      );
    }
    const [organizer] = await executor
      .select()
      .from(organizerProfiles)
      .where(eq(organizerProfiles.userId, auth.userId));
    if (!organizer) {
      throw new AppError(
        403,
        ErrorCode.ORGANIZER_REQUIRED,
        'Accept the Organizer Integrity Policy to create competitions',
      );
    }
    if (organizer.status !== 'active') {
      throw new AppError(403, ErrorCode.ORGANIZER_REQUIRED, 'Your organizer status is suspended');
    }
    return organizer;
  }

  /** What each organizer tier may run (O-114, O-115, O-122). */
  private checkTierRights(
    organizer: Organizer,
    isOfficial: boolean,
    isRated: boolean,
    visibility: string,
  ): void {
    if (isOfficial && organizer.tier !== 'official') {
      throw new AppError(
        403,
        ErrorCode.ORGANIZER_REQUIRED,
        'Only Official organizers can run Official competitions',
      );
    }
    if (isRated && organizer.tier === 'community') {
      throw new AppError(
        403,
        ErrorCode.ORGANIZER_REQUIRED,
        'Rated competitions need a Verified or Official organizer',
      );
    }
    if (visibility === 'public' && organizer.tier === 'community') {
      throw new AppError(
        403,
        ErrorCode.ORGANIZER_REQUIRED,
        'Public listing needs a Verified or Official organizer',
      );
    }
  }

  // ── helpers ────────────────────────────────────────────────────────────────

  /** Module-internal (used by EntryService). */
  expectStatus(c: Competition, allowed: CompetitionStatusValue[]): void {
    if (!allowed.includes(c.status)) {
      throw new AppError(
        409,
        ErrorCode.COMPETITION_STATE,
        `Not possible while the competition is ${c.status.replace(/_/g, ' ')}`,
      );
    }
  }

  /** Module-internal (used by RuleExceptionService). */
  expectNotEnded(c: Competition): void {
    if (ENDED.includes(c.status)) {
      throw new AppError(
        409,
        ErrorCode.COMPETITION_STATE,
        `Not possible while the competition is ${c.status}`,
      );
    }
  }

  /** Module-internal (used by RuleExceptionService). */
  expectVersion(c: Competition, version: number): void {
    if (c.version !== version) {
      throw new AppError(
        409,
        ErrorCode.COMPETITION_STALE,
        'The competition changed since you loaded it',
      );
    }
  }

  private expectFuture(opensAt: Date): void {
    if (opensAt <= this.clock.now()) {
      throw new AppError(
        422,
        ErrorCode.COMPETITION_INVALID,
        'Registration must open in the future',
        {
          registrationOpensAt: ['must be in the future'],
        },
      );
    }
  }

  /** Module-internal (used by EntryService). */
  async lockRow(slug: string, tx: Tx): Promise<Competition> {
    const [c] = await tx
      .select()
      .from(competitions)
      .where(eq(competitions.slug, slug))
      .for('update');
    if (!c) throw AppError.notFound();
    return c;
  }

  /** Module-internal (used by RuleExceptionService). */
  async insertVersion(
    tx: Tx,
    competitionId: string,
    versionNo: number,
    rules: CompetitionRules,
    changelog: string | null,
    userId: string,
    now: Date,
    exceptionId: string | null = null,
  ): Promise<void> {
    await tx.insert(competitionRuleVersions).values({
      competitionId,
      versionNo,
      rules: rules as unknown as Record<string, unknown>,
      criticalHash: criticalHash(rules),
      changelog,
      exceptionId,
      createdBy: userId,
      createdAt: now,
    });
  }

  /** Module-internal (used by RuleExceptionService). */
  async currentRules(c: Competition, executor: DbExecutor): Promise<CompetitionRules> {
    const [v] = await executor
      .select({ rules: competitionRuleVersions.rules })
      .from(competitionRuleVersions)
      .where(
        and(
          eq(competitionRuleVersions.competitionId, c.id),
          eq(competitionRuleVersions.versionNo, c.currentRuleVersionNo!),
        ),
      );
    return v!.rules as unknown as CompetitionRules;
  }

  /** Module-internal (used by RuleExceptionService). */
  async activeStaff(competitionId: string, executor: DbExecutor): Promise<StaffRow[]> {
    return executor
      .select()
      .from(competitionStaff)
      .where(
        and(eq(competitionStaff.competitionId, competitionId), isNull(competitionStaff.revokedAt)),
      );
  }

  private async load(slug: string, executor: DbExecutor) {
    const [row] = await executor
      .select({
        c: competitions,
        organizer: { username: users.username, tier: organizerProfiles.tier },
      })
      .from(competitions)
      .innerJoin(users, eq(users.id, competitions.organizerUserId))
      .innerJoin(organizerProfiles, eq(organizerProfiles.userId, competitions.organizerUserId))
      .where(eq(competitions.slug, slug));
    return row ?? null;
  }

  /** Module-internal (used by RuleExceptionService). */
  async manageViewById(auth: AuthContext, id: string): Promise<CompetitionManageResponse> {
    const [c] = await this.db
      .select({ slug: competitions.slug })
      .from(competitions)
      .where(eq(competitions.id, id));
    return this.manageView(auth, c!.slug);
  }

  private summary(c: Competition, organizer: string, tier: Organizer['tier']): CompetitionSummary {
    return {
      id: c.id,
      slug: c.slug,
      name: c.name,
      entryType: c.entryType,
      visibility: c.visibility,
      status: c.status,
      isOfficial: c.isOfficial,
      isRated: c.isRated,
      requiresVerifiedGameId: c.requiresVerifiedGameId,
      capacity: c.capacity,
      confirmedCount: c.confirmedCount,
      timezone: c.timezone,
      registrationOpensAt: c.registrationOpensAt.toISOString(),
      registrationClosesAt: c.registrationClosesAt.toISOString(),
      rosterLockAt: c.rosterLockAt?.toISOString() ?? null,
      entryCheckInOpensAt: c.entryCheckInOpensAt?.toISOString() ?? null,
      entryCheckInClosesAt: c.entryCheckInClosesAt?.toISOString() ?? null,
      organizer: { username: organizer, tier },
      publishedAt: c.publishedAt?.toISOString() ?? null,
    };
  }

  private async full(
    c: Competition,
    organizer: { username: string; tier: Organizer['tier'] },
    executor: DbExecutor,
  ): Promise<CompetitionResponse> {
    const [v] = await executor
      .select()
      .from(competitionRuleVersions)
      .where(
        and(
          eq(competitionRuleVersions.competitionId, c.id),
          eq(competitionRuleVersions.versionNo, c.currentRuleVersionNo!),
        ),
      );
    const versions = await executor
      .select()
      .from(competitionRuleVersions)
      .where(eq(competitionRuleVersions.competitionId, c.id))
      .orderBy(asc(competitionRuleVersions.versionNo));
    return {
      ...this.summary(c, organizer.username, organizer.tier),
      version: c.version,
      rules: {
        versionNo: v!.versionNo,
        rules: v!.rules as unknown as CompetitionRules,
        createdAt: v!.createdAt.toISOString(),
      },
      ruleHistory: versions
        .filter((x) => x.versionNo <= c.currentRuleVersionNo!)
        .map((x, i, all) => ({
          versionNo: x.versionNo,
          changelog: x.changelog,
          createdAt: x.createdAt.toISOString(),
          critical: i === 0 || x.criticalHash !== all[i - 1]!.criticalHash,
        })),
    };
  }

  private async manageResponse(
    c: Competition,
    organizer: { username: string; tier: Organizer['tier'] },
    staff: StaffRow[],
    actor: Actor,
    executor: DbExecutor,
  ): Promise<CompetitionManageResponse> {
    const base = await this.full(c, organizer, executor);
    const names = staff.length
      ? await executor
          .select({ id: users.id, username: users.username })
          .from(users)
          .where(
            inArray(
              users.id,
              staff.map((s) => s.userId),
            ),
          )
      : [];
    let projection: CompetitionManageResponse['projection'] = null;
    try {
      const { projection: p } = validateRules(
        base.rules.rules,
        c.entryType,
        engineTier(c.isOfficial, organizer.tier),
      );
      projection = {
        rounds: p.rounds,
        fixtures: p.fixtures,
        games: p.games,
        maxFixturesPerEntry: p.maxFixturesPerEntry,
      };
    } catch {
      // The organizer's tier changed since these rules were saved; publishing will refuse them.
    }
    return {
      ...base,
      capacityReview: c.capacityReview,
      cancelReason: c.cancelReason,
      projection,
      staff: staff.map((s) => ({
        id: s.id,
        username: names.find((n) => n.id === s.userId)?.username ?? '',
        role: s.role,
        canDecideDisputes: s.canDecideDisputes,
        grantedAt: s.grantedAt.toISOString(),
      })),
      ruleExceptions: await listRuleExceptions(executor, eq(ruleExceptions.competitionId, c.id)),
      canManage: actor !== 'referee',
    };
  }

  /** Module-internal: refuses rule changes while an exception is pending or not yet applied. */
  async expectNoOpenException(competitionId: string, executor: DbExecutor): Promise<void> {
    const [open] = await executor
      .select({ id: ruleExceptions.id })
      .from(ruleExceptions)
      .where(
        and(
          eq(ruleExceptions.competitionId, competitionId),
          or(
            eq(ruleExceptions.status, 'pending'),
            and(eq(ruleExceptions.status, 'approved'), isNull(ruleExceptions.appliedAt)),
          ),
        ),
      );
    if (open) {
      throw new AppError(
        409,
        ErrorCode.RULE_EXCEPTION_OPEN,
        'A rule exception is open; it must be decided and applied, or withdrawn, first',
      );
    }
  }
}

export type { ParsedRules };
