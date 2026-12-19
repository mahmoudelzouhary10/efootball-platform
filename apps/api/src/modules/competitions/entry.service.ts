import { Inject, Injectable } from '@nestjs/common';
import {
  CompetitionRules,
  EntryItem,
  EntryListResponse,
  ErrorCode,
  ManageEntryItem,
  ParticipationBlocker,
  ParticipationResponse,
  ManageEntryListResponse,
} from '@efp/contracts';
import { and, asc, desc, eq, inArray, isNotNull, isNull, max, or } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { DB, Database, DbExecutor, Tx, uniqueViolationConstraint } from '../../db/db.module';
import {
  clanMemberships,
  clans,
  competitions,
  competitionStaff,
  entryClanSnapshots,
  entryRosterDepartures,
  entryRosterMembers,
  CompetitionStatusValue,
  entries,
  playerProfiles,
  ruleExceptions,
  users,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../identity/session.service';
import { CompetitionNotice, Jobs } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
import { PlayersService } from '../players/players.service';
import { mediaUrl } from '../media/media.service';
import { CompetitionService } from './competition.service';
import { rostersOf } from './roster.queries';

type Competition = typeof competitions.$inferSelect;
type Entry = typeof entries.$inferSelect;

const ACTIVE_ENTRY: Entry['status'][] = ['pending', 'confirmed', 'waitlisted'];
/** Places can still change hands (promotion, withdrawal) until seeding starts (plan §2.2). */
const BEFORE_SEEDING: CompetitionStatusValue[] = [
  'registration_open',
  'registration_closed',
  'entry_check_in',
];
const MANAGERS = ['organizer', 'competition_moderator', 'admin'] as const;

/**
 * Individual entries (P03-04; plan §2.2, §4, §13.2).
 *
 * - Every change locks the competition row first, so registrations, approvals, withdrawals and
 *   promotions are serialized per competition; the confirmed count is kept by a trigger and
 *   capped by a CHECK, so the database refuses any overbooking path.
 * - Eligibility (account, profile, O-122 verification, staff conflicts) is checked when entering
 *   and again before every promotion.
 * - The waiting list is first come, first served by arrival order under the lock (`waitlist_seq`,
 *   never reused). Promotion is automatic when a place opens.
 * - Competition check-in happens before the draw: a missing check-in withdraws the entry before
 *   any fixture exists, so it can never become a match loss or a result.
 */
@Injectable()
export class EntryService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
    private readonly players: PlayersService,
    private readonly competitionsSvc: CompetitionService,
  ) {}

  // ── the player ─────────────────────────────────────────────────────────────

  async register(auth: AuthContext, slug: string): Promise<ManageEntryItem> {
    const id = await this.db.transaction(async (tx) => {
      const c = await this.competitionsSvc.lockRow(slug, tx);
      if (c.publishedAt === null) throw AppError.notFound();
      if (c.entryType !== 'individual') {
        throw new AppError(
          409,
          ErrorCode.NOT_AVAILABLE_YET,
          'Clan registration arrives with clan rosters',
        );
      }
      const now = this.clock.now();
      if (
        c.status !== 'registration_open' ||
        now < c.registrationOpensAt ||
        now >= c.registrationClosesAt
      ) {
        throw new AppError(409, ErrorCode.REGISTRATION_CLOSED, 'Registration is not open');
      }
      const profile = await this.players.requireProfile(auth.userId, tx);
      const problem = await this.ineligible(tx, c, auth.userId, profile.gameIdVerifiedAt);
      if (problem) throw problem.error;
      const rules = await this.competitionsSvc.currentRules(c, tx);
      const { approval, waitingList } = registrationRules(rules);
      let status: Entry['status'];
      let waitlistSeq: number | null = null;
      if (approval === 'manual') status = 'pending';
      else if (c.confirmedCount < (await this.effectiveCapacity(tx, c))) status = 'confirmed';
      else if (waitingList) {
        status = 'waitlisted';
        waitlistSeq = await this.nextSeq(tx, c.id);
      } else throw new AppError(409, ErrorCode.COMPETITION_FULL, 'Every place is taken');
      let entryId: string;
      try {
        const [row] = await tx
          .insert(entries)
          .values({
            competitionId: c.id,
            entrantType: 'individual',
            playerProfileId: profile.id,
            status,
            waitlistSeq,
            registeredBy: auth.userId,
            registeredAt: now,
          })
          .returning({ id: entries.id });
        entryId = row!.id;
      } catch (err) {
        if (uniqueViolationConstraint(err) === 'uq_entry_player_active') {
          throw new AppError(
            409,
            ErrorCode.ALREADY_REGISTERED,
            'You are already registered in this competition',
          );
        }
        throw err;
      }
      await this.record(tx, auth.userId, c, 'competition.entry_registered', {
        entryId,
        status,
        waitlistSeq,
      });
      return entryId;
    });
    return this.manageItem(id);
  }

  async withdraw(
    auth: AuthContext,
    slug: string,
    reason: string | undefined,
  ): Promise<ManageEntryItem> {
    const id = await this.db.transaction(async (tx) => {
      const c = await this.competitionsSvc.lockRow(slug, tx);
      const entry = await this.ownActiveEntry(tx, c, auth.userId);
      this.competitionsSvc.expectStatus(c, BEFORE_SEEDING);
      await tx
        .update(entries)
        .set({
          status: 'withdrawn',
          waitlistSeq: entry.waitlistSeq,
          withdrawnBy: auth.userId,
          withdrawnAt: this.clock.now(),
          withdrawReason: reason?.trim() || 'Withdrawn by the player',
          version: entry.version + 1,
        })
        .where(eq(entries.id, entry.id));
      await this.record(tx, auth.userId, c, 'competition.entry_withdrawn', {
        entryId: entry.id,
        from: entry.status,
      });
      if (entry.status === 'confirmed') await this.fillFromWaitlist(tx, c.id, auth.userId);
      return entry.id;
    });
    return this.manageItem(id);
  }

  async checkIn(auth: AuthContext, slug: string): Promise<ManageEntryItem> {
    const id = await this.db.transaction(async (tx) => {
      const c = await this.competitionsSvc.lockRow(slug, tx);
      const entry = await this.ownActiveEntry(tx, c, auth.userId);
      const now = this.clock.now();
      if (
        c.status !== 'entry_check_in' ||
        !c.entryCheckInOpensAt ||
        !c.entryCheckInClosesAt ||
        now < c.entryCheckInOpensAt ||
        now >= c.entryCheckInClosesAt
      ) {
        throw new AppError(409, ErrorCode.REGISTRATION_CLOSED, 'Check-in is not open');
      }
      if (entry.status === 'pending') {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Your entry has not been accepted yet',
        );
      }
      if (entry.checkedInAt) return entry.id;
      await tx
        .update(entries)
        .set({ checkedInAt: now, version: entry.version + 1 })
        .where(eq(entries.id, entry.id));
      await this.record(tx, auth.userId, c, 'competition.entry_checked_in', {
        entryId: entry.id,
        status: entry.status,
      });
      return entry.id;
    });
    return this.manageItem(id);
  }

  /** The player's latest entry in this competition, active or not. */
  async mine(auth: AuthContext, slug: string): Promise<ManageEntryItem> {
    const [c] = await this.db.select().from(competitions).where(eq(competitions.slug, slug));
    if (!c) throw AppError.notFound();
    const [row] = await this.db
      .select({ id: entries.id })
      .from(entries)
      .innerJoin(playerProfiles, eq(playerProfiles.id, entries.playerProfileId))
      .where(and(eq(entries.competitionId, c.id), eq(playerProfiles.userId, auth.userId)))
      .orderBy(desc(entries.registeredAt))
      .limit(1);
    if (!row) throw AppError.notFound('You have no entry in this competition');
    return this.manageItem(row.id);
  }

  /**
   * The viewer's participation (P03-08): their entry or their clan's, and every reason they
   * cannot register now, from the same checks the register actions run.
   */
  async participation(auth: AuthContext, slug: string): Promise<ParticipationResponse> {
    const [c] = await this.db.select().from(competitions).where(eq(competitions.slug, slug));
    if (!c || c.publishedAt === null) throw AppError.notFound();
    const rules = await this.competitionsSvc.currentRules(c, this.db);
    const now = this.clock.now();
    const { approval, waitingList } = rules.registration ?? {
      approval: 'automatic' as const,
      waitingList: true,
    };
    const state: ParticipationResponse['registration']['state'] =
      c.status === 'registration_open' &&
      now >= c.registrationOpensAt &&
      now < c.registrationClosesAt
        ? 'open'
        : ['draft', 'published'].includes(c.status) || now < c.registrationOpensAt
          ? 'not_open'
          : 'closed';
    const full = c.confirmedCount >= (await this.effectiveCapacity(this.db, c));
    const blockers: ParticipationBlocker[] = [];
    const block = (code: ParticipationBlocker['code'], message: string) =>
      blockers.push({ code, message });
    if (state === 'not_open') block('registration_not_open', 'Registration has not opened yet');
    if (state === 'closed') block('registration_closed', 'Registration is closed');
    if (state === 'open' && full && (approval === 'manual' ? false : !waitingList)) {
      block('full', 'Every place is taken and there is no waiting list');
    }
    if (!auth.emailVerified) block('verify_email', 'Confirm your email address first');

    const staffRows = await this.competitionsSvc.activeStaff(c.id, this.db);
    const canManage =
      c.organizerUserId === auth.userId ||
      staffRows.some((st) => st.userId === auth.userId) ||
      auth.roles.some((r) => r === 'owner' || r === 'admin');

    const [profile] = await this.db
      .select()
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, auth.userId));
    let entry: ManageEntryItem | null = null;
    let clan: ParticipationResponse['clan'] = null;

    if (c.entryType === 'individual') {
      if (!profile) block('no_profile', 'Create your player profile first');
      else {
        const [row] = await this.db
          .select({ id: entries.id })
          .from(entries)
          .where(
            and(
              eq(entries.competitionId, c.id),
              eq(entries.playerProfileId, profile.id),
              inArray(entries.status, ACTIVE_ENTRY),
            ),
          );
        if (row) {
          entry = await this.manageItem(row.id);
          block('already_registered', 'You are registered');
        }
      }
      const problem = await this.ineligible(
        this.db,
        c,
        auth.userId,
        profile ? profile.gameIdVerifiedAt : new Date(0),
      );
      if (problem) block(blockerCode(problem.error.code), sentence(problem.reason));
    } else {
      const [membership] = profile
        ? await this.db
            .select({ m: clanMemberships, clan: clans })
            .from(clanMemberships)
            .innerJoin(clans, eq(clans.id, clanMemberships.clanId))
            .where(and(eq(clanMemberships.playerId, profile.id), isNull(clanMemberships.leftAt)))
        : [];
      if (!profile) block('no_profile', 'Create your player profile first');
      else if (!membership) block('no_clan', 'Join a clan first: clans enter this competition');
      else {
        const [row] = await this.db
          .select({ id: entries.id })
          .from(entries)
          .where(
            and(
              eq(entries.competitionId, c.id),
              eq(entries.clanId, membership.clan.id),
              inArray(entries.status, ACTIVE_ENTRY),
            ),
          );
        const clanEntry = row ? await this.manageItem(row.id) : null;
        const mine = clanEntry?.roster?.find((m) => m.username === auth.username) ?? null;
        clan = {
          tag: membership.clan.tag,
          name: membership.clan.name,
          logoUrl: mediaUrl(membership.clan.logoMediaId),
          role: membership.m.role,
          entry: clanEntry,
          rostered: !!mine && !mine.departed,
          captain: !!mine?.captain,
        };
        if (clanEntry) block('already_registered', 'Your clan is registered');
        if (membership.m.role === 'member') {
          block('not_clan_official', 'Only your clan leader or a co-leader can register the clan');
        }
        if (membership.clan.status !== 'active') block('clan_inactive', 'Your clan is not active');
        const problem = await this.ineligible(this.db, c, auth.userId, new Date(0));
        if (problem) block(blockerCode(problem.error.code), sentence(problem.reason));
      }
    }
    return {
      signedIn: true,
      registration: { state, full, waitingList, approval },
      canRegister: blockers.length === 0,
      wouldWaitlist: approval === 'automatic' && full && waitingList,
      blockers,
      entry,
      clan,
      canManage,
    };
  }

  // ── staff ──────────────────────────────────────────────────────────────────

  async approve(auth: AuthContext, slug: string, entryId: string): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const { c } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, BEFORE_SEEDING);
      const entry = await this.lockEntry(tx, c.id, entryId);
      if (entry.status !== 'pending') {
        throw new AppError(409, ErrorCode.COMPETITION_STATE, `This entry is ${entry.status}`);
      }
      const problem = await this.ineligibleEntry(tx, c, entry);
      if (problem) throw problem.error;
      const rules = await this.competitionsSvc.currentRules(c, tx);
      const now = this.clock.now();
      // Approved during check-in: the chance to check in starts now (never in an expired window).
      const checkInFrom =
        c.status === 'entry_check_in' && c.entryCheckInClosesAt && now < c.entryCheckInClosesAt
          ? { checkInAvailableAt: now }
          : {};
      if (c.confirmedCount < (await this.effectiveCapacity(tx, c))) {
        await tx
          .update(entries)
          .set({
            status: 'confirmed',
            ...checkInFrom,
            decidedBy: auth.userId,
            decidedAt: now,
            version: entry.version + 1,
          })
          .where(eq(entries.id, entry.id));
        await this.notifyEntry(tx, entry, c, {
          type: 'entry_confirmed',
          competitionName: c.name,
          slug: c.slug,
          how: 'approved',
        });
      } else if (registrationRules(rules).waitingList) {
        await tx
          .update(entries)
          .set({
            status: 'waitlisted',
            ...checkInFrom,
            waitlistSeq: await this.nextSeq(tx, c.id),
            decidedBy: auth.userId,
            decidedAt: now,
            version: entry.version + 1,
          })
          .where(eq(entries.id, entry.id));
      } else {
        throw new AppError(409, ErrorCode.COMPETITION_FULL, 'Every place is taken');
      }
      await this.record(tx, auth.userId, c, 'competition.entry_approved', { entryId: entry.id });
    });
    return this.manageItem(entryId);
  }

  async reject(
    auth: AuthContext,
    slug: string,
    entryId: string,
    reason: string,
  ): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const { c } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, BEFORE_SEEDING);
      const entry = await this.lockEntry(tx, c.id, entryId);
      if (entry.status !== 'pending') {
        throw new AppError(409, ErrorCode.COMPETITION_STATE, `This entry is ${entry.status}`);
      }
      await tx
        .update(entries)
        .set({
          status: 'rejected',
          decidedBy: auth.userId,
          decidedAt: this.clock.now(),
          decisionReason: reason,
          version: entry.version + 1,
        })
        .where(eq(entries.id, entry.id));
      await this.entryEnded(tx, entry, `Entry rejected: ${reason}`);
      await this.notifyEntry(tx, entry, c, {
        type: 'entry_rejected',
        competitionName: c.name,
        slug: c.slug,
        reason,
      });
      await this.record(tx, auth.userId, c, 'competition.entry_rejected', {
        entryId: entry.id,
        reason,
      });
    });
    return this.manageItem(entryId);
  }

  private entryEndedHook?: (tx: Tx, e: Entry, reason: string) => Promise<void>;

  /** ClanEntryService releases a clan entry's unlocked roster when the entry ends. */
  onEntryEnded(hook: NonNullable<EntryService['entryEndedHook']>): void {
    this.entryEndedHook = hook;
  }

  /** Module-internal: the entry left the active statuses (withdrawn or rejected). */
  async entryEnded(tx: Tx, e: Entry, reason: string): Promise<void> {
    if (e.entrantType === 'clan') await this.entryEndedHook?.(tx, e, reason);
  }

  /** registration_open → registration_closed, at or after the published closing time. */
  private registrationClosedHook?: (
    tx: Tx,
    c: Competition,
    actorUserId: string,
  ) => Promise<Record<string, number> | null>;

  /** ClanEntryService locks clan rosters in the same transaction as the close. */
  onRegistrationClosed(hook: NonNullable<EntryService['registrationClosedHook']>): void {
    this.registrationClosedHook = hook;
  }

  async closeRegistration(auth: AuthContext, slug: string, version: number) {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, ['registration_open']);
      this.competitionsSvc.expectVersion(c, version);
      const now = this.clock.now();
      if (now < c.registrationClosesAt) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Registration closes at the published time',
        );
      }
      await tx
        .update(competitions)
        .set({ status: 'registration_closed', version: c.version + 1, updatedAt: now })
        .where(eq(competitions.id, c.id));
      // Clan rosters lock here unless the rules publish a later lock time (plan §13.2).
      const rosterLock = await this.registrationClosedHook?.(tx, c, auth.userId);
      await this.record(tx, auth.userId, c, 'competition.registration_closed', {
        actor,
        confirmed: c.confirmedCount,
        ...(rosterLock ? { rosters: rosterLock } : {}),
      });
      return c.id;
    });
    return this.competitionsSvc.manageViewById(auth, id);
  }

  /** registration_closed → entry_check_in, when the rules ask for check-in and its window opens. */
  async openCheckIn(auth: AuthContext, slug: string, version: number) {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, ['registration_closed']);
      this.competitionsSvc.expectVersion(c, version);
      const rules = await this.competitionsSvc.currentRules(c, tx);
      if (!rules.entryCheckIn || !c.entryCheckInOpensAt) {
        throw new AppError(409, ErrorCode.COMPETITION_STATE, 'The rules have no check-in');
      }
      const now = this.clock.now();
      if (now < c.entryCheckInOpensAt) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Check-in opens at the published time',
        );
      }
      if (!c.entryCheckInClosesAt || now >= c.entryCheckInClosesAt) {
        // An expired window would withdraw players who never had a chance to check in.
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'The published check-in window has already passed; it cannot be opened',
        );
      }
      // Everyone holding a place or waiting can check in from now on.
      await tx
        .update(entries)
        .set({ checkInAvailableAt: now })
        .where(
          and(
            eq(entries.competitionId, c.id),
            inArray(entries.status, ['confirmed', 'waitlisted']),
            isNull(entries.checkInAvailableAt),
          ),
        );
      await tx
        .update(competitions)
        .set({ status: 'entry_check_in', version: c.version + 1, updatedAt: now })
        .where(eq(competitions.id, c.id));
      await this.record(tx, auth.userId, c, 'competition.check_in_opened', { actor });
      return c.id;
    });
    return this.competitionsSvc.manageViewById(auth, id);
  }

  /**
   * entry_check_in → seeding, at or after the check-in deadline. Confirmed entries that did not
   * check in are withdrawn before the draw (no fixture exists: no match, no result, no loss); their
   * places go to checked-in waiting entries in order, after their eligibility is checked again.
   */
  /**
   * Seeding (and the draw) can only start once every registration is decided. The approve and
   * reject routes stay open until then, so this never leaves an entry stuck.
   */
  async expectNoPending(tx: DbExecutor, competitionId: string): Promise<void> {
    const pending = await tx
      .select({ id: entries.id })
      .from(entries)
      .where(and(eq(entries.competitionId, competitionId), eq(entries.status, 'pending')));
    if (pending.length) {
      throw new AppError(
        409,
        ErrorCode.COMPETITION_STATE,
        `${pending.length} pending registrations must be approved or rejected first`,
        { entries: pending.map((p) => p.id) },
      );
    }
  }

  async closeCheckIn(auth: AuthContext, slug: string, version: number) {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, ['entry_check_in']);
      this.competitionsSvc.expectVersion(c, version);
      const now = this.clock.now();
      if (!c.entryCheckInClosesAt || now < c.entryCheckInClosesAt) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Check-in closes at the published time',
        );
      }
      // Pending registrations are decided first: approval and rejection end at seeding.
      await this.expectNoPending(tx, c.id);
      const unchecked = await tx
        .select()
        .from(entries)
        .where(
          and(
            eq(entries.competitionId, c.id),
            eq(entries.status, 'confirmed'),
            isNull(entries.checkedInAt),
          ),
        )
        .for('update');
      // Only entries that actually had a chance to check in are withdrawn. The others keep their
      // place; staff record their attendance (or they withdraw) before the draw.
      const closesAt = c.entryCheckInClosesAt;
      const missing = unchecked.filter(
        (e) => e.checkInAvailableAt !== null && e.checkInAvailableAt < closesAt,
      );
      const notOffered = unchecked.filter((e) => !missing.includes(e)).map((e) => e.id);
      for (const e of missing) {
        await tx
          .update(entries)
          .set({
            status: 'withdrawn',
            withdrawnBy: null,
            withdrawnAt: now,
            withdrawReason: 'Did not check in before the draw',
            version: e.version + 1,
          })
          .where(eq(entries.id, e.id));
        await this.entryEnded(tx, e, 'Entry withdrawn: did not check in');
        await this.notifyEntry(tx, e, c, {
          type: 'entry_withdrawn_no_check_in',
          competitionName: c.name,
          slug: c.slug,
        });
      }
      const promoted = await this.fillFromWaitlist(tx, c.id, auth.userId, { checkedInOnly: true });
      await tx
        .update(competitions)
        .set({ status: 'seeding', version: c.version + 1, updatedAt: now })
        .where(eq(competitions.id, c.id));
      await this.record(tx, auth.userId, c, 'competition.check_in_closed', {
        actor,
        withdrawnForNoCheckIn: missing.length,
        keptWithoutCheckInOpportunity: notOffered,
        promoted,
      });
      return c.id;
    });
    return this.competitionsSvc.manageViewById(auth, id);
  }

  /**
   * Recovery for an entry that never had a check-in opportunity (approved after the window, for
   * example): staff record its attendance with a reason, before the draw. Not for entries that
   * had the chance; for them the published rule (withdrawal at close) applies.
   */
  async confirmAttendance(
    auth: AuthContext,
    slug: string,
    entryId: string,
    reason: string,
  ): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, ['entry_check_in', 'seeding']);
      const entry = await this.lockEntry(tx, c.id, entryId);
      if (entry.status !== 'confirmed' || entry.checkedInAt) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Only a confirmed entry without a check-in',
        );
      }
      const hadChance =
        entry.checkInAvailableAt !== null &&
        c.entryCheckInClosesAt !== null &&
        entry.checkInAvailableAt < c.entryCheckInClosesAt;
      if (hadChance) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'This entry had the chance to check in; the published check-in rule applies',
        );
      }
      await tx
        .update(entries)
        .set({
          checkedInAt: this.clock.now(),
          checkInConfirmedBy: auth.userId,
          checkInNote: reason,
          version: entry.version + 1,
        })
        .where(eq(entries.id, entry.id));
      await this.record(tx, auth.userId, c, 'competition.entry_attendance_confirmed', {
        actor,
        entryId: entry.id,
        reason,
      });
    });
    return this.manageItem(entryId);
  }

  // ── lists ──────────────────────────────────────────────────────────────────

  /** Public: confirmed entries and the waiting list in order. Verification status only. */
  async publicList(slug: string): Promise<EntryListResponse> {
    const [c] = await this.db.select().from(competitions).where(eq(competitions.slug, slug));
    if (!c || c.publishedAt === null) throw AppError.notFound();
    const items = await this.items(
      this.db,
      and(eq(entries.competitionId, c.id), inArray(entries.status, ['confirmed', 'waitlisted'])),
    );
    return {
      confirmed: items.filter((i) => i.status === 'confirmed').map(toPublic),
      waitlisted: items.filter((i) => i.status === 'waitlisted').map(toPublic),
    };
  }

  async manageList(auth: AuthContext, slug: string): Promise<ManageEntryListResponse> {
    await this.competitionsSvc.manageView(auth, slug); // 404 unless organizer, staff or admin
    const [c] = await this.db.select().from(competitions).where(eq(competitions.slug, slug));
    return { items: await this.items(this.db, eq(entries.competitionId, c!.id)) };
  }

  // ── module-internal ────────────────────────────────────────────────────────

  /** User ids of everyone with an active entry (for rule-change notices). */
  async activeEntrantUserIds(competitionId: string, executor: DbExecutor): Promise<string[]> {
    const players = await executor
      .select({ userId: playerProfiles.userId })
      .from(entries)
      .innerJoin(playerProfiles, eq(playerProfiles.id, entries.playerProfileId))
      .where(and(eq(entries.competitionId, competitionId), inArray(entries.status, ACTIVE_ENTRY)));
    // Clan entries: every roster member still on the roster and not departed, plus the clan's
    // leader and co-leaders.
    const rostered = await executor
      .select({ userId: playerProfiles.userId })
      .from(entryRosterMembers)
      .innerJoin(entries, eq(entries.id, entryRosterMembers.entryId))
      .innerJoin(playerProfiles, eq(playerProfiles.id, entryRosterMembers.playerProfileId))
      .leftJoin(
        entryRosterDepartures,
        eq(entryRosterDepartures.rosterMemberId, entryRosterMembers.id),
      )
      .where(
        and(
          eq(entries.competitionId, competitionId),
          inArray(entries.status, ACTIVE_ENTRY),
          isNull(entryRosterMembers.removedAt),
          isNull(entryRosterDepartures.id),
        ),
      );
    const officials = await executor
      .select({ userId: playerProfiles.userId })
      .from(entries)
      .innerJoin(
        clanMemberships,
        and(eq(clanMemberships.clanId, entries.clanId), isNull(clanMemberships.leftAt)),
      )
      .innerJoin(playerProfiles, eq(playerProfiles.id, clanMemberships.playerId))
      .where(
        and(
          eq(entries.competitionId, competitionId),
          inArray(entries.status, ACTIVE_ENTRY),
          inArray(clanMemberships.role, ['leader', 'co_leader']),
        ),
      );
    return [...new Set([...players, ...rostered, ...officials].map((r) => r.userId))];
  }

  /**
   * Fills open places from the waiting list, first come first served, re-checking eligibility
   * for each candidate. An entry that is no longer eligible leaves the list with the reason;
   * during check-in only entries that checked in are promoted. Call with the competition locked.
   */
  async fillFromWaitlist(
    tx: Tx,
    competitionId: string,
    actorUserId: string | null,
    opts: { checkedInOnly?: boolean } = {},
  ): Promise<number> {
    const [c] = await tx.select().from(competitions).where(eq(competitions.id, competitionId));
    if (!c || !BEFORE_SEEDING.includes(c.status)) return 0;
    const checkedInOnly = opts.checkedInOnly || c.status === 'entry_check_in';
    let confirmed = c.confirmedCount;
    const capacity = await this.effectiveCapacity(tx, c);
    let promoted = 0;
    const queue = await tx
      .select()
      .from(entries)
      .where(and(eq(entries.competitionId, c.id), eq(entries.status, 'waitlisted')))
      .orderBy(asc(entries.waitlistSeq))
      .for('update');
    for (const e of queue) {
      if (confirmed >= capacity) break;
      if (checkedInOnly && !e.checkedInAt) continue;
      // A clan entry below its roster minimum is not given a place automatically (plan §7).
      if (e.rosterState === 'incomplete') continue;
      const problem = await this.ineligibleEntry(tx, c, e);
      if (problem) {
        await tx
          .update(entries)
          .set({
            status: 'rejected',
            decidedAt: this.clock.now(),
            decisionReason: `No longer eligible: ${problem.reason}`,
            version: e.version + 1,
          })
          .where(eq(entries.id, e.id));
        await this.entryEnded(tx, e, `Entry rejected: no longer eligible: ${problem.reason}`);
        await this.notifyEntry(tx, e, c, {
          type: 'entry_rejected',
          competitionName: c.name,
          slug: c.slug,
          reason: `No longer eligible: ${problem.reason}`,
        });
        await this.record(tx, actorUserId, c, 'competition.entry_dropped_from_waitlist', {
          entryId: e.id,
          reason: problem.reason,
        });
        continue;
      }
      await tx
        .update(entries)
        .set({ status: 'confirmed', version: e.version + 1 })
        .where(eq(entries.id, e.id));
      await this.notifyEntry(tx, e, c, {
        type: 'entry_confirmed',
        competitionName: c.name,
        slug: c.slug,
        how: 'promoted',
      });
      await this.record(tx, actorUserId, c, 'competition.entry_promoted', {
        entryId: e.id,
        waitlistSeq: e.waitlistSeq,
      });
      confirmed += 1;
      promoted += 1;
    }
    return promoted;
  }

  /**
   * The capacity new confirmations may use: never above a lower capacity proposed by an open
   * rule exception, so approving it can never strand a confirmed entry.
   */
  async effectiveCapacity(tx: DbExecutor, c: Competition): Promise<number> {
    const open = await tx
      .select({ rules: ruleExceptions.proposedRules })
      .from(ruleExceptions)
      .where(
        and(
          eq(ruleExceptions.competitionId, c.id),
          or(
            eq(ruleExceptions.status, 'pending'),
            and(eq(ruleExceptions.status, 'approved'), isNull(ruleExceptions.appliedAt)),
          ),
        ),
      );
    const proposed = open.map((o) => (o.rules as { capacity?: number }).capacity ?? c.capacity);
    return Math.min(c.capacity, ...proposed);
  }

  // ── helpers ────────────────────────────────────────────────────────────────

  /** Why this person cannot hold a place now, or null. */
  /** Module-internal (used by ClanEntryService). */
  async ineligible(
    tx: DbExecutor,
    c: Competition,
    userId: string,
    gameIdVerifiedAt: Date | null,
  ): Promise<{ reason: string; error: AppError } | null> {
    const [user] = await tx
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, userId));
    if (!user || user.status !== 'active') {
      return {
        reason: 'the account is not active',
        error: AppError.forbidden('The account is not active'),
      };
    }
    if (c.requiresVerifiedGameId && !gameIdVerifiedAt) {
      // O-122: official and rated competitions, and any that ask for it.
      return {
        reason: 'a verified Game ID is required',
        error: new AppError(
          403,
          ErrorCode.GAME_ID_VERIFICATION_REQUIRED,
          'This competition needs a verified Game ID',
        ),
      };
    }
    const staff = await tx
      .select({ id: competitionStaff.id })
      .from(competitionStaff)
      .where(
        and(
          eq(competitionStaff.competitionId, c.id),
          eq(competitionStaff.userId, userId),
          isNull(competitionStaff.revokedAt),
        ),
      );
    if (c.organizerUserId === userId || staff.length > 0) {
      return {
        reason: 'organizer or staff of this competition',
        error: new AppError(
          409,
          ErrorCode.COMPETITION_STAFF_CONFLICT,
          'Organizers and staff cannot enter their own competition',
        ),
      };
    }
    return null;
  }

  /** Module-internal (used by ClanEntryService). */
  async ineligibleEntry(
    tx: DbExecutor,
    c: Competition,
    e: Entry,
  ): Promise<{ reason: string; error: AppError } | null> {
    if (e.entrantType === 'clan') {
      const [clan] = await tx
        .select({ status: clans.status })
        .from(clans)
        .where(eq(clans.id, e.clanId!));
      if (!clan || clan.status !== 'active') {
        return {
          reason: 'the clan is not active',
          error: AppError.forbidden('The clan is not active'),
        };
      }
      return null;
    }
    const [p] = await tx
      .select({ userId: playerProfiles.userId, verifiedAt: playerProfiles.gameIdVerifiedAt })
      .from(playerProfiles)
      .where(eq(playerProfiles.id, e.playerProfileId!));
    return this.ineligible(tx, c, p!.userId, p!.verifiedAt);
  }

  /** Module-internal (used by ClanEntryService). */
  async nextSeq(tx: Tx, competitionId: string): Promise<number> {
    const [row] = await tx
      .select({ n: max(entries.waitlistSeq) })
      .from(entries)
      .where(and(eq(entries.competitionId, competitionId), isNotNull(entries.waitlistSeq)));
    return (row?.n ?? 0) + 1;
  }

  private async ownActiveEntry(tx: Tx, c: Competition, userId: string): Promise<Entry> {
    const [row] = await tx
      .select({ e: entries })
      .from(entries)
      .innerJoin(playerProfiles, eq(playerProfiles.id, entries.playerProfileId))
      .where(
        and(
          eq(entries.competitionId, c.id),
          eq(playerProfiles.userId, userId),
          inArray(entries.status, ACTIVE_ENTRY),
        ),
      )
      .for('update', { of: entries });
    if (!row) throw AppError.notFound('You have no active entry in this competition');
    return row.e;
  }

  /** Module-internal (used by ClanEntryService). */
  async lockEntry(tx: Tx, competitionId: string, entryId: string): Promise<Entry> {
    const [e] = await tx
      .select()
      .from(entries)
      .where(and(eq(entries.id, entryId), eq(entries.competitionId, competitionId)))
      .for('update');
    if (!e) throw AppError.notFound();
    return e;
  }

  /** Module-internal (used by ClanEntryService). */
  async notifyEntry(tx: Tx, e: Entry, _c: Competition, notice: CompetitionNotice): Promise<void> {
    // A clan entry is told through its leader and co-leaders.
    const recipients =
      e.entrantType === 'clan'
        ? await tx
            .select({ userId: playerProfiles.userId })
            .from(clanMemberships)
            .innerJoin(playerProfiles, eq(playerProfiles.id, clanMemberships.playerId))
            .where(
              and(
                eq(clanMemberships.clanId, e.clanId!),
                isNull(clanMemberships.leftAt),
                inArray(clanMemberships.role, ['leader', 'co_leader']),
              ),
            )
        : await tx
            .select({ userId: playerProfiles.userId })
            .from(playerProfiles)
            .where(eq(playerProfiles.id, e.playerProfileId!));
    for (const r of recipients) {
      await this.jobs.enqueue(
        Jobs.email,
        { kind: 'competition_notice', userId: r.userId, notice },
        { tx },
      );
    }
  }

  /** Module-internal (used by ClanEntryService). */
  async record(
    tx: Tx,
    actorUserId: string | null,
    c: Competition,
    action: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.audit.record(
      { actorUserId, action, targetType: 'competition', targetId: c.id, metadata },
      tx,
    );
  }

  private async items(
    executor: DbExecutor,
    where: ReturnType<typeof and>,
  ): Promise<ManageEntryItem[]> {
    const rows = await executor
      .select({
        e: entries,
        p: playerProfiles,
        username: users.username,
        clan: { name: clans.name, tag: clans.tag, logo: clans.logoMediaId },
        snapshot: entryClanSnapshots,
      })
      .from(entries)
      .leftJoin(playerProfiles, eq(playerProfiles.id, entries.playerProfileId))
      .leftJoin(users, eq(users.id, playerProfiles.userId))
      .leftJoin(clans, eq(clans.id, entries.clanId))
      .leftJoin(entryClanSnapshots, eq(entryClanSnapshots.entryId, entries.id))
      .where(where)
      .orderBy(asc(entries.registeredAt), asc(entries.id));
    const rosters = await rostersOf(
      executor,
      rows.filter((r) => r.e.entrantType === 'clan').map((r) => r.e.id),
    );
    const waiting = rows
      .filter((r) => r.e.status === 'waitlisted')
      .sort((a, b) => a.e.waitlistSeq! - b.e.waitlistSeq!)
      .map((r) => r.e.id);
    const ordered = [
      ...rows.filter((r) => r.e.status !== 'waitlisted'),
      ...waiting.map((id) => rows.find((r) => r.e.id === id)!),
    ];
    return ordered.map(({ e, p, username, clan, snapshot }) => ({
      id: e.id,
      status: e.status,
      waitlistPosition: e.status === 'waitlisted' ? waiting.indexOf(e.id) + 1 : null,
      player:
        p && username
          ? {
              username,
              displayName: p.displayName,
              countryCode: p.countryCode,
              gameIdVerified: p.gameIdVerifiedAt !== null,
            }
          : null,
      // O-6: after the lock, the clan as it was at the lock.
      clan: snapshot
        ? {
            name: snapshot.clanName,
            tag: snapshot.clanTag,
            logoUrl: mediaUrl(snapshot.logoMediaId),
          }
        : clan?.name
          ? { name: clan.name, tag: clan.tag, logoUrl: mediaUrl(clan.logo) }
          : null,
      rosterState: e.rosterState,
      roster: e.entrantType === 'clan' ? (rosters.get(e.id) ?? []) : null,
      registeredAt: e.registeredAt.toISOString(),
      checkedInAt: e.checkedInAt?.toISOString() ?? null,
      decisionReason: e.decisionReason,
      withdrawReason: e.withdrawReason,
    }));
  }

  async manageItemById(entryId: string): Promise<ManageEntryItem> {
    return this.manageItem(entryId);
  }

  private async manageItem(entryId: string): Promise<ManageEntryItem> {
    const [e] = await this.db
      .select({ competitionId: entries.competitionId })
      .from(entries)
      .where(eq(entries.id, entryId));
    const all = await this.items(
      this.db,
      and(
        eq(entries.competitionId, e!.competitionId),
        or(eq(entries.id, entryId), eq(entries.status, 'waitlisted')),
      ),
    );
    return all.find((i) => i.id === entryId)!;
  }
}

function registrationRules(rules: CompetitionRules) {
  return rules.registration ?? { approval: 'automatic' as const, waitingList: true };
}

function toPublic(i: ManageEntryItem): EntryItem {
  return {
    id: i.id,
    status: i.status,
    waitlistPosition: i.waitlistPosition,
    player: i.player,
    clan: i.clan,
    rosterState: i.rosterState,
    roster: i.roster,
    registeredAt: i.registeredAt,
    checkedInAt: i.checkedInAt,
  };
}

function blockerCode(code: string): ParticipationBlocker['code'] {
  if (code === ErrorCode.GAME_ID_VERIFICATION_REQUIRED) return 'game_id_unverified';
  if (code === ErrorCode.COMPETITION_STAFF_CONFLICT) return 'staff_conflict';
  return 'account_inactive';
}

const sentence = (reason: string) => reason.charAt(0).toUpperCase() + reason.slice(1);
