import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { CompetitionRules, ErrorCode, ManageEntryItem, RegisterClanInput } from '@efp/contracts';
import { and, eq, inArray, isNull, notInArray, sql } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { DB, Database, Tx, uniqueViolationConstraint } from '../../db/db.module';
import {
  clanMemberships,
  clans,
  competitions,
  CompetitionStatusValue,
  entries,
  entryCaptains,
  entryClanSnapshots,
  entryRosterDepartures,
  entryRosterMembers,
  playerProfiles,
  users,
} from '../../db/schema';
import { ClanMembershipService, MembershipEndedEvent } from '../clans/clan-membership.service';
import type { AuthContext } from '../identity/session.service';
import { CompetitionService } from './competition.service';
import { EntryService } from './entry.service';

type Competition = typeof competitions.$inferSelect;
type Entry = typeof entries.$inferSelect;
type Member = typeof entryRosterMembers.$inferSelect;

const ACTIVE_ENTRY: Entry['status'][] = ['pending', 'confirmed', 'waitlisted'];
const BEFORE_SEEDING: CompetitionStatusValue[] = [
  'registration_open',
  'registration_closed',
  'entry_check_in',
];
/** The draw has not run yet: rosters may still be completed by an audited late addition. */
const BEFORE_DRAW: CompetitionStatusValue[] = ['registration_closed', 'entry_check_in', 'seeding'];
const ENDED: CompetitionStatusValue[] = ['completed', 'archived', 'cancelled'];
const MANAGERS = ['organizer', 'competition_moderator', 'admin'] as const;

/**
 * Clan entries and their competition rosters (P03-05; plan §3, §4, §7, §13.2; O-6, O-9, O-13,
 * O-122).
 *
 * - The leader or a co-leader registers the clan and edits the roster before the lock; only the
 *   leader withdraws the clan and appoints or revokes the one captain.
 * - Lock order is always clan, then competition, then roster rows, so membership changes,
 *   registrations and the lock sequence never deadlock and always see each other's results.
 * - At the lock (registration close by default, or the published lock time): waiting-list
 *   promotions first, then every member is checked again (membership, account, O-122
 *   verification, staff conflicts), then the snapshot. Below the minimum the entry is
 *   `incomplete`: never forfeited automatically; staff withdraw it or make an audited late
 *   addition the rules allow.
 * - A player who leaves or is kicked keeps the locked snapshot row (so they can never represent
 *   another clan in the same competition) and gets a separate departure record; captain powers
 *   end in the same transaction. Results, claims and open cases are not touched here.
 */
@Injectable()
export class ClanEntryService implements OnModuleInit {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly competitionsSvc: CompetitionService,
    private readonly entriesSvc: EntryService,
    private readonly clanMembership: ClanMembershipService,
  ) {}

  onModuleInit(): void {
    this.clanMembership.onMembershipEnded((tx, event) => this.recordDeparture(tx, event));
    this.entriesSvc.onEntryEnded(async (tx, e, reason) => {
      await this.revokeCaptain(tx, e.id, null, 'competition_ended');
      await this.releaseRoster(tx, e, null, reason);
    });
    this.entriesSvc.onRegistrationClosed(async (tx, c, actorUserId) => {
      if (c.entryType !== 'clan') return null;
      const rules = await this.competitionsSvc.currentRules(c, tx);
      if (rules.roster?.lock === 'scheduled') return null;
      return this.lockRosters(tx, c, actorUserId);
    });
  }

  // ── registration and roster (leader, co-leader) ────────────────────────────

  async register(
    auth: AuthContext,
    slug: string,
    input: RegisterClanInput,
  ): Promise<ManageEntryItem> {
    const id = await this.db.transaction(async (tx) => {
      const clan = await this.shareLockClanByTag(tx, input.clanTag);
      const actor = await this.officialRole(tx, clan.id, auth.userId);
      if (actor !== 'leader' && actor !== 'co_leader') {
        throw AppError.forbidden('Only the clan leader or a co-leader can register the clan');
      }
      const c = await this.competitionsSvc.lockRow(slug, tx);
      if (c.publishedAt === null) throw AppError.notFound();
      if (c.entryType !== 'clan')
        throw new AppError(409, ErrorCode.COMPETITION_STATE, 'This is an individual competition');
      const now = this.clock.now();
      if (
        c.status !== 'registration_open' ||
        now < c.registrationOpensAt ||
        now >= c.registrationClosesAt
      ) {
        throw new AppError(409, ErrorCode.REGISTRATION_CLOSED, 'Registration is not open');
      }
      // The registering official may not be staff or the organizer (conflict of interest).
      const officialProblem = await this.entriesSvc.ineligible(tx, c, auth.userId, new Date(0));
      if (officialProblem) throw officialProblem.error;
      const rules = await this.competitionsSvc.currentRules(c, tx);
      const limits = rules.roster!;
      const usernames = [...new Set(input.roster.map((u) => u.toLowerCase()))];
      if (usernames.length < limits.min || usernames.length > limits.max) {
        throw new AppError(
          422,
          ErrorCode.COMPETITION_INVALID,
          'The roster size is outside the published limits',
          {
            roster: [`needs ${limits.min} to ${limits.max} players`],
          },
        );
      }
      const players = [];
      const errors: Record<string, string[]> = {};
      for (const username of usernames) {
        const problem = await this.memberProblem(tx, c, clan.id, username);
        if (typeof problem === 'string') errors[`roster.${username}`] = [problem];
        else players.push(problem);
      }
      if (Object.keys(errors).length) {
        throw new AppError(
          422,
          ErrorCode.COMPETITION_INVALID,
          'Some players cannot be on this roster',
          errors,
        );
      }
      const { approval, waitingList } = rules.registration ?? {
        approval: 'automatic',
        waitingList: true,
      };
      let status: Entry['status'];
      let waitlistSeq: number | null = null;
      if (approval === 'manual') status = 'pending';
      else if (c.confirmedCount < (await this.entriesSvc.effectiveCapacity(tx, c)))
        status = 'confirmed';
      else if (waitingList) {
        status = 'waitlisted';
        waitlistSeq = await this.entriesSvc.nextSeq(tx, c.id);
      } else throw new AppError(409, ErrorCode.COMPETITION_FULL, 'Every place is taken');
      try {
        const [entry] = await tx
          .insert(entries)
          .values({
            competitionId: c.id,
            entrantType: 'clan',
            clanId: clan.id,
            status,
            waitlistSeq,
            rosterState: 'editable',
            registeredBy: auth.userId,
            registeredAt: now,
          })
          .returning({ id: entries.id });
        for (const p of players) {
          await tx.insert(entryRosterMembers).values({
            entryId: entry!.id,
            competitionId: c.id,
            playerProfileId: p.profileId,
            addedBy: auth.userId,
            addedAt: now,
          });
        }
        await this.entriesSvc.record(tx, auth.userId, c, 'competition.clan_registered', {
          entryId: entry!.id,
          clanId: clan.id,
          status,
          roster: players.length,
        });
        return entry!.id;
      } catch (err) {
        throw this.translate(err);
      }
    });
    return this.entriesSvc.manageItemById(id);
  }

  async addMember(
    auth: AuthContext,
    slug: string,
    entryId: string,
    username: string,
  ): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const { c, entry, clanId } = await this.lockForOfficial(auth, slug, entryId, tx, [
        'leader',
        'co_leader',
      ]);
      const rules = await this.competitionsSvc.currentRules(c, tx);
      this.expectEditable(entry, c, rules);
      await this.expectNotRostered(tx, c.id, username);
      const count = await this.rosterSize(tx, entry.id);
      if (count >= rules.roster!.max) {
        throw new AppError(422, ErrorCode.COMPETITION_INVALID, 'The roster is full', {
          roster: [`at most ${rules.roster!.max} players`],
        });
      }
      const problem = await this.memberProblem(tx, c, clanId, username);
      if (typeof problem === 'string') {
        throw new AppError(
          422,
          ErrorCode.COMPETITION_INVALID,
          'This player cannot be on this roster',
          { [`roster.${username}`]: [problem] },
        );
      }
      try {
        await tx.insert(entryRosterMembers).values({
          entryId: entry.id,
          competitionId: c.id,
          playerProfileId: problem.profileId,
          addedBy: auth.userId,
          addedAt: this.clock.now(),
        });
      } catch (err) {
        throw this.translate(err);
      }
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.roster_added', {
        entryId: entry.id,
        playerId: problem.profileId,
      });
    });
    return this.entriesSvc.manageItemById(entryId);
  }

  async removeMember(
    auth: AuthContext,
    slug: string,
    entryId: string,
    username: string,
  ): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const { c, entry } = await this.lockForOfficial(auth, slug, entryId, tx, [
        'leader',
        'co_leader',
      ]);
      this.expectEditable(entry, c, await this.competitionsSvc.currentRules(c, tx));
      const member = await this.memberByUsername(tx, entry.id, username);
      await this.removeRow(tx, member, auth.userId, 'Removed by a clan official');
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.roster_removed', {
        entryId: entry.id,
        playerId: member.playerProfileId,
      });
    });
    return this.entriesSvc.manageItemById(entryId);
  }

  async withdraw(
    auth: AuthContext,
    slug: string,
    entryId: string,
    reason: string | undefined,
  ): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const { c, entry } = await this.lockForOfficial(auth, slug, entryId, tx, ['leader']);
      this.competitionsSvc.expectStatus(c, BEFORE_SEEDING);
      await this.withdrawEntry(
        tx,
        c,
        entry,
        auth.userId,
        reason?.trim() || 'Withdrawn by the clan leader',
      );
    });
    return this.entriesSvc.manageItemById(entryId);
  }

  // ── captain (leader only, O-13) ────────────────────────────────────────────

  async appointCaptain(
    auth: AuthContext,
    slug: string,
    entryId: string,
    username: string,
  ): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const { c, entry } = await this.lockForOfficial(auth, slug, entryId, tx, ['leader']);
      if (ENDED.includes(c.status))
        throw new AppError(409, ErrorCode.COMPETITION_STATE, `The competition is ${c.status}`);
      const member = await this.memberByUsername(tx, entry.id, username);
      const [departed] = await tx
        .select()
        .from(entryRosterDepartures)
        .where(eq(entryRosterDepartures.rosterMemberId, member.id));
      if (departed)
        throw new AppError(409, ErrorCode.COMPETITION_STATE, 'This player has left the clan');
      const now = this.clock.now();
      await this.revokeCaptain(tx, entry.id, auth.userId, 'leader_revoked');
      await tx.insert(entryCaptains).values({
        entryId: entry.id,
        rosterMemberId: member.id,
        appointedBy: auth.userId,
        appointedAt: now,
      });
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.captain_appointed', {
        entryId: entry.id,
        playerId: member.playerProfileId,
      });
    });
    return this.entriesSvc.manageItemById(entryId);
  }

  async removeCaptain(auth: AuthContext, slug: string, entryId: string): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const { c, entry } = await this.lockForOfficial(auth, slug, entryId, tx, ['leader']);
      const revoked = await this.revokeCaptain(tx, entry.id, auth.userId, 'leader_revoked');
      if (!revoked) throw new AppError(409, ErrorCode.COMPETITION_STATE, 'There is no captain');
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.captain_revoked', {
        entryId: entry.id,
        reason: 'leader_revoked',
      });
    });
    return this.entriesSvc.manageItemById(entryId);
  }

  /** Competition check-in for a clan entry: its leader, a co-leader or its captain. */
  async checkIn(auth: AuthContext, slug: string, entryId: string): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const { c, entry, role } = await this.lockForOfficial(auth, slug, entryId, tx, [
        'leader',
        'co_leader',
        'captain',
      ]);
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
      if (entry.status === 'pending')
        throw new AppError(409, ErrorCode.COMPETITION_STATE, 'The entry has not been accepted yet');
      if (entry.checkedInAt) return;
      await tx
        .update(entries)
        .set({ checkedInAt: now, version: entry.version + 1 })
        .where(eq(entries.id, entry.id));
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.entry_checked_in', {
        entryId: entry.id,
        by: role,
      });
    });
    return this.entriesSvc.manageItemById(entryId);
  }

  // ── staff ──────────────────────────────────────────────────────────────────

  /** The scheduled roster lock (rules: `lock: scheduled`), at or after the published time. */
  async lockRostersAction(auth: AuthContext, slug: string, version: number) {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, ['registration_closed', 'entry_check_in', 'seeding']);
      this.competitionsSvc.expectVersion(c, version);
      const rules = await this.competitionsSvc.currentRules(c, tx);
      if (c.entryType !== 'clan' || rules.roster?.lock !== 'scheduled' || !c.rosterLockAt) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Rosters lock when registration closes',
        );
      }
      if (this.clock.now() < c.rosterLockAt) {
        throw new AppError(409, ErrorCode.COMPETITION_STATE, 'Rosters lock at the published time');
      }
      const result = await this.lockRosters(tx, c, auth.userId);
      await tx
        .update(competitions)
        .set({ version: c.version + 1, updatedAt: this.clock.now() })
        .where(eq(competitions.id, c.id));
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.rosters_locked', {
        actor,
        ...result,
      });
      return c.id;
    });
    return this.competitionsSvc.manageViewById(auth, id);
  }

  /**
   * The lock sequence (plan §13.2), with the competition row locked by the caller:
   * 1. waiting-list promotions; 2. every member checked again, ineligible ones removed with the
   * reason; 3. the snapshot (O-6). Entries below the minimum become `incomplete`.
   */
  async lockRosters(
    tx: Tx,
    c: Competition,
    actorUserId: string | null,
  ): Promise<{ locked: number; incomplete: number; removed: number }> {
    if (c.entryType !== 'clan') return { locked: 0, incomplete: 0, removed: 0 };
    await this.entriesSvc.fillFromWaitlist(tx, c.id, actorUserId);
    const rules = await this.competitionsSvc.currentRules(c, tx);
    const now = this.clock.now();
    const open = await tx
      .select()
      .from(entries)
      .where(
        and(
          eq(entries.competitionId, c.id),
          inArray(entries.status, ACTIVE_ENTRY),
          eq(entries.rosterState, 'editable'),
        ),
      )
      .for('update');
    let locked = 0;
    let incomplete = 0;
    let removed = 0;
    for (const entry of open) {
      const members = await tx
        .select()
        .from(entryRosterMembers)
        .where(and(eq(entryRosterMembers.entryId, entry.id), isNull(entryRosterMembers.removedAt)))
        .for('update');
      const departedIds = new Set(
        members.length
          ? (
              await tx
                .select({ id: entryRosterDepartures.rosterMemberId })
                .from(entryRosterDepartures)
                .where(
                  inArray(
                    entryRosterDepartures.rosterMemberId,
                    members.map((m) => m.id),
                  ),
                )
            ).map((r) => r.id)
          : [],
      );
      let kept = 0;
      for (const m of members) {
        if (departedIds.has(m.id)) {
          // Left after the published lock time: on the snapshot as they were, marked departed.
          const [snap] = await tx
            .select({
              role: clanMemberships.role,
              displayName: playerProfiles.displayName,
              verifiedAt: playerProfiles.gameIdVerifiedAt,
            })
            .from(entryRosterDepartures)
            .innerJoin(
              clanMemberships,
              eq(clanMemberships.id, entryRosterDepartures.clanMembershipId),
            )
            .innerJoin(playerProfiles, eq(playerProfiles.id, clanMemberships.playerId))
            .where(eq(entryRosterDepartures.rosterMemberId, m.id));
          await tx
            .update(entryRosterMembers)
            .set({
              lockedAt: now,
              clanRoleAtLock: snap!.role,
              displayNameAtLock: snap!.displayName,
              gameIdVerifiedAtLock: snap!.verifiedAt !== null,
            })
            .where(eq(entryRosterMembers.id, m.id));
          continue;
        }
        const problem = await this.memberStillEligible(tx, c, entry.clanId!, m.playerProfileId);
        if (problem) {
          await this.removeRow(tx, m, actorUserId, `Not eligible at the roster lock: ${problem}`);
          await this.entriesSvc.record(tx, actorUserId, c, 'competition.roster_removed_at_lock', {
            entryId: entry.id,
            playerId: m.playerProfileId,
            reason: problem,
          });
          removed += 1;
          continue;
        }
        const [snap] = await tx
          .select({
            role: clanMemberships.role,
            displayName: playerProfiles.displayName,
            verifiedAt: playerProfiles.gameIdVerifiedAt,
          })
          .from(playerProfiles)
          .innerJoin(
            clanMemberships,
            and(
              eq(clanMemberships.playerId, playerProfiles.id),
              eq(clanMemberships.clanId, entry.clanId!),
              isNull(clanMemberships.leftAt),
            ),
          )
          .where(eq(playerProfiles.id, m.playerProfileId));
        await tx
          .update(entryRosterMembers)
          .set({
            lockedAt: now,
            clanRoleAtLock: snap!.role,
            displayNameAtLock: snap!.displayName,
            gameIdVerifiedAtLock: snap!.verifiedAt !== null,
          })
          .where(eq(entryRosterMembers.id, m.id));
        kept += 1;
      }
      const [clan] = await tx.select().from(clans).where(eq(clans.id, entry.clanId!));
      await tx.insert(entryClanSnapshots).values({
        entryId: entry.id,
        clanName: clan!.name,
        clanTag: clan!.tag,
        logoMediaId: clan!.logoMediaId,
        takenAt: now,
      });
      const state = kept < rules.roster!.min ? 'incomplete' : 'locked';
      await tx
        .update(entries)
        .set({ rosterState: state, version: entry.version + 1 })
        .where(eq(entries.id, entry.id));
      if (state === 'incomplete') incomplete += 1;
      else locked += 1;
    }
    return { locked, incomplete, removed };
  }

  /**
   * A visible, audited late addition after the lock (plan §7, §13.2), by staff, within the
   * published `lateAdditions` limit, before the draw. The player joins already snapshotted.
   */
  async lateAddition(
    auth: AuthContext,
    slug: string,
    entryId: string,
    username: string,
    reason: string,
  ): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const pre = await this.entryBySlug(tx, slug, entryId);
      await this.shareLockClan(tx, pre.clanId!);
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, BEFORE_DRAW);
      const entry = await this.entriesSvc.lockEntry(tx, c.id, entryId);
      if (
        !ACTIVE_ENTRY.includes(entry.status) ||
        entry.rosterState === 'editable' ||
        entry.rosterState === null
      ) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Late additions are for locked rosters',
        );
      }
      const rules = await this.competitionsSvc.currentRules(c, tx);
      const [{ late }] = (await tx
        .select({ late: sql<number>`count(*)::int` })
        .from(entryRosterMembers)
        .where(
          and(eq(entryRosterMembers.entryId, entry.id), eq(entryRosterMembers.lateAddition, true)),
        )) as [{ late: number }];
      if (late >= rules.roster!.lateAdditions) {
        throw new AppError(
          409,
          ErrorCode.ROSTER_LOCKED,
          `The rules allow ${rules.roster!.lateAdditions} late additions`,
        );
      }
      await this.expectNotRostered(tx, c.id, username);
      if ((await this.rosterSize(tx, entry.id)) >= rules.roster!.max) {
        throw new AppError(422, ErrorCode.COMPETITION_INVALID, 'The roster is full', {
          roster: [`at most ${rules.roster!.max} players`],
        });
      }
      const problem = await this.memberProblem(tx, c, entry.clanId!, username);
      if (typeof problem === 'string') {
        throw new AppError(422, ErrorCode.COMPETITION_INVALID, 'This player cannot be added', {
          [`roster.${username}`]: [problem],
        });
      }
      const now = this.clock.now();
      try {
        await tx.insert(entryRosterMembers).values({
          entryId: entry.id,
          competitionId: c.id,
          playerProfileId: problem.profileId,
          addedBy: auth.userId,
          addedAt: now,
          lateAddition: true,
          lateAdditionReason: reason,
          lockedAt: now,
          clanRoleAtLock: problem.role,
          displayNameAtLock: problem.displayName,
          gameIdVerifiedAtLock: problem.verified,
        });
      } catch (err) {
        throw this.translate(err);
      }
      if (
        entry.rosterState === 'incomplete' &&
        (await this.rosterSize(tx, entry.id)) >= rules.roster!.min
      ) {
        await tx
          .update(entries)
          .set({ rosterState: 'locked', version: entry.version + 1 })
          .where(eq(entries.id, entry.id));
      }
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.roster_late_addition', {
        actor,
        entryId: entry.id,
        playerId: problem.profileId,
        reason,
      });
    });
    return this.entriesSvc.manageItemById(entryId);
  }

  /** Staff withdraw an entry whose roster is incomplete, before the draw, with a reason. No forfeit: no fixture exists yet. */
  async staffWithdraw(
    auth: AuthContext,
    slug: string,
    entryId: string,
    reason: string,
  ): Promise<ManageEntryItem> {
    await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, BEFORE_DRAW);
      const entry = await this.entriesSvc.lockEntry(tx, c.id, entryId);
      if (entry.rosterState !== 'incomplete' || !ACTIVE_ENTRY.includes(entry.status)) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Only an entry with an incomplete roster can be withdrawn by staff',
        );
      }
      await this.withdrawEntry(tx, c, entry, auth.userId, reason);
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.entry_withdrawn_by_staff', {
        actor,
        entryId: entry.id,
        reason,
      });
    });
    return this.entriesSvc.manageItemById(entryId);
  }

  // ── departures (O-9), called inside the clan module's transaction ──────────

  async recordDeparture(tx: Tx, event: MembershipEndedEvent): Promise<void> {
    const rows = await tx
      .select({ m: entryRosterMembers, e: entries, c: competitions })
      .from(entryRosterMembers)
      .innerJoin(entries, eq(entries.id, entryRosterMembers.entryId))
      .innerJoin(competitions, eq(competitions.id, entries.competitionId))
      .leftJoin(
        entryRosterDepartures,
        eq(entryRosterDepartures.rosterMemberId, entryRosterMembers.id),
      )
      .where(
        and(
          eq(entryRosterMembers.playerProfileId, event.playerProfileId),
          eq(entries.clanId, event.clanId),
          isNull(entryRosterMembers.removedAt),
          isNull(entryRosterDepartures.id),
          inArray(entries.status, ACTIVE_ENTRY),
          notInArray(competitions.status, ENDED),
        ),
      )
      .for('update', { of: entryRosterMembers });
    for (const { m, e, c } of rows) {
      const lockPassed =
        event.at >= this.effectiveLockAt(c, await this.competitionsSvc.currentRules(c, tx));
      if (m.lockedAt === null && !lockPassed) {
        // Before the lock: the player simply leaves the roster.
        await this.removeRow(
          tx,
          m,
          event.byUserId,
          event.kind === 'kicked'
            ? `Kicked from the clan${event.reason ? `: ${event.reason}` : ''}`
            : 'Left the clan',
        );
        await this.entriesSvc.record(tx, event.byUserId, c, 'competition.roster_removed', {
          entryId: e.id,
          playerId: m.playerProfileId,
          cause: event.kind,
        });
        continue;
      }
      if (event.kind === 'kicked' && !event.reason) {
        throw new AppError(
          422,
          ErrorCode.KICK_REASON_REQUIRED,
          'This player is on a locked competition roster; give a reason for the kick',
        );
      }
      // After the lock (or its published time, if the lock action has not run yet): the row stays
      // and the departure is recorded beside it (O-9). The lock action snapshots such rows.
      await tx.insert(entryRosterDepartures).values({
        rosterMemberId: m.id,
        departedAt: event.at,
        kind: event.kind,
        kickedBy: event.kind === 'kicked' ? event.byUserId : null,
        kickReason: event.kind === 'kicked' ? event.reason : null,
        clanMembershipId: event.membershipId,
      });
      const revoked = await this.revokeCaptainOf(tx, m.id, event.byUserId, 'departed');
      await this.entriesSvc.record(tx, event.byUserId, c, 'competition.roster_departure', {
        entryId: e.id,
        playerId: m.playerProfileId,
        kind: event.kind,
        captainRevoked: revoked,
        ...(event.reason ? { reason: event.reason } : {}),
      });
    }
  }

  // ── helpers ────────────────────────────────────────────────────────────────

  private async withdrawEntry(
    tx: Tx,
    c: Competition,
    entry: Entry,
    byUserId: string,
    reason: string,
  ): Promise<void> {
    if (!ACTIVE_ENTRY.includes(entry.status))
      throw new AppError(409, ErrorCode.COMPETITION_STATE, `This entry is ${entry.status}`);
    await tx
      .update(entries)
      .set({
        status: 'withdrawn',
        withdrawnBy: byUserId,
        withdrawnAt: this.clock.now(),
        withdrawReason: reason,
        version: entry.version + 1,
      })
      .where(eq(entries.id, entry.id));
    await this.revokeCaptain(tx, entry.id, byUserId, 'competition_ended');
    await this.releaseRoster(tx, entry, byUserId, `Entry withdrawn: ${reason}`);
    await this.entriesSvc.record(tx, byUserId, c, 'competition.entry_withdrawn', {
      entryId: entry.id,
      from: entry.status,
      reason,
    });
    if (entry.status === 'confirmed') await this.entriesSvc.fillFromWaitlist(tx, c.id, byUserId);
  }

  /**
   * An entry that ends before its roster locks gives its players back: unlocked rows are marked
   * removed with the reason (kept as history), so they may be rostered again. Locked rows and rows
   * with a departure record stay: O-9 still binds them.
   */
  async releaseRoster(
    tx: Tx,
    entry: Entry,
    byUserId: string | null,
    reason: string,
  ): Promise<number> {
    const rows = await tx
      .select({ id: entryRosterMembers.id })
      .from(entryRosterMembers)
      .leftJoin(
        entryRosterDepartures,
        eq(entryRosterDepartures.rosterMemberId, entryRosterMembers.id),
      )
      .where(
        and(
          eq(entryRosterMembers.entryId, entry.id),
          isNull(entryRosterMembers.removedAt),
          isNull(entryRosterMembers.lockedAt),
          isNull(entryRosterDepartures.id),
        ),
      )
      .for('update', { of: entryRosterMembers });
    if (rows.length === 0) return 0;
    await tx
      .update(entryRosterMembers)
      .set({
        removedAt: this.clock.now(),
        removedBy: byUserId,
        removalReason: reason.slice(0, 500),
      })
      .where(
        inArray(
          entryRosterMembers.id,
          rows.map((r) => r.id),
        ),
      );
    return rows.length;
  }

  /** Locks clan (share), competition and entry, and checks the caller's role for that entry. */
  private async lockForOfficial(
    auth: AuthContext,
    slug: string,
    entryId: string,
    tx: Tx,
    allowed: ('leader' | 'co_leader' | 'captain')[],
  ): Promise<{ c: Competition; entry: Entry; clanId: string; role: string }> {
    const pre = await this.entryBySlug(tx, slug, entryId);
    await this.shareLockClan(tx, pre.clanId!);
    const c = await this.competitionsSvc.lockRow(slug, tx);
    const entry = await this.entriesSvc.lockEntry(tx, c.id, entryId);
    if (!ACTIVE_ENTRY.includes(entry.status))
      throw new AppError(409, ErrorCode.COMPETITION_STATE, `This entry is ${entry.status}`);
    let role: string | null = await this.officialRole(tx, entry.clanId!, auth.userId);
    if (role === 'member') role = null;
    if (!role || !allowed.includes(role as 'leader')) {
      if (allowed.includes('captain') && (await this.isCaptain(tx, entry.id, auth.userId)))
        role = 'captain';
      else throw AppError.forbidden();
    }
    return { c, entry, clanId: entry.clanId!, role };
  }

  private async entryBySlug(tx: Tx, slug: string, entryId: string): Promise<Entry> {
    const [row] = await tx
      .select({ e: entries })
      .from(entries)
      .innerJoin(competitions, eq(competitions.id, entries.competitionId))
      .where(
        and(eq(entries.id, entryId), eq(competitions.slug, slug), eq(entries.entrantType, 'clan')),
      );
    if (!row) throw AppError.notFound();
    return row.e;
  }

  private async shareLockClan(tx: Tx, clanId: string): Promise<void> {
    await tx.select({ id: clans.id }).from(clans).where(eq(clans.id, clanId)).for('share');
  }

  private async shareLockClanByTag(tx: Tx, tag: string) {
    const [clan] = await tx.select().from(clans).where(eq(clans.tag, tag)).for('share');
    if (!clan || clan.status !== 'active') throw AppError.notFound('No active clan with that tag');
    return clan;
  }

  /** The user's current role in the clan, or null. */
  private async officialRole(
    tx: Tx,
    clanId: string,
    userId: string,
  ): Promise<'leader' | 'co_leader' | 'member' | null> {
    const [row] = await tx
      .select({ role: clanMemberships.role })
      .from(clanMemberships)
      .innerJoin(playerProfiles, eq(playerProfiles.id, clanMemberships.playerId))
      .where(
        and(
          eq(clanMemberships.clanId, clanId),
          eq(playerProfiles.userId, userId),
          isNull(clanMemberships.leftAt),
        ),
      );
    return row?.role ?? null;
  }

  private async isCaptain(tx: Tx, entryId: string, userId: string): Promise<boolean> {
    const [row] = await tx
      .select({ id: entryCaptains.id })
      .from(entryCaptains)
      .innerJoin(entryRosterMembers, eq(entryRosterMembers.id, entryCaptains.rosterMemberId))
      .innerJoin(playerProfiles, eq(playerProfiles.id, entryRosterMembers.playerProfileId))
      .leftJoin(
        entryRosterDepartures,
        eq(entryRosterDepartures.rosterMemberId, entryRosterMembers.id),
      )
      .where(
        and(
          eq(entryCaptains.entryId, entryId),
          isNull(entryCaptains.revokedAt),
          eq(playerProfiles.userId, userId),
          isNull(entryRosterDepartures.id),
        ),
      );
    return !!row;
  }

  /** Why the named player cannot join this roster, or their profile facts. */
  private async memberProblem(
    tx: Tx,
    c: Competition,
    clanId: string,
    username: string,
  ): Promise<
    | string
    | {
        profileId: string;
        role: 'leader' | 'co_leader' | 'member';
        displayName: string;
        verified: boolean;
      }
  > {
    const [row] = await tx
      .select({ p: playerProfiles, userId: users.id })
      .from(users)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, users.id))
      .where(eq(users.username, username));
    if (!row) return 'no player with that username';
    const [membership] = await tx
      .select({ role: clanMemberships.role })
      .from(clanMemberships)
      .where(
        and(
          eq(clanMemberships.clanId, clanId),
          eq(clanMemberships.playerId, row.p.id),
          isNull(clanMemberships.leftAt),
        ),
      );
    if (!membership) return 'not a member of the clan';
    const problem = await this.entriesSvc.ineligible(tx, c, row.userId, row.p.gameIdVerifiedAt);
    if (problem) return problem.reason;
    return {
      profileId: row.p.id,
      role: membership.role,
      displayName: row.p.displayName,
      verified: row.p.gameIdVerifiedAt !== null,
    };
  }

  private async memberStillEligible(
    tx: Tx,
    c: Competition,
    clanId: string,
    profileId: string,
  ): Promise<string | null> {
    const [row] = await tx
      .select({ username: users.username })
      .from(playerProfiles)
      .innerJoin(users, eq(users.id, playerProfiles.userId))
      .where(eq(playerProfiles.id, profileId));
    const result = await this.memberProblem(tx, c, clanId, row!.username);
    return typeof result === 'string' ? result : null;
  }

  private async memberByUsername(tx: Tx, entryId: string, username: string): Promise<Member> {
    const [row] = await tx
      .select({ m: entryRosterMembers })
      .from(entryRosterMembers)
      .innerJoin(playerProfiles, eq(playerProfiles.id, entryRosterMembers.playerProfileId))
      .innerJoin(users, eq(users.id, playerProfiles.userId))
      .where(
        and(
          eq(entryRosterMembers.entryId, entryId),
          eq(users.username, username),
          isNull(entryRosterMembers.removedAt),
        ),
      )
      .for('update', { of: entryRosterMembers });
    if (!row) throw AppError.notFound('That player is not on this roster');
    return row.m;
  }

  /** O-9: one roster per player per competition, also after leaving a locked roster. */
  private async expectNotRostered(tx: Tx, competitionId: string, username: string): Promise<void> {
    const [row] = await tx
      .select({ id: entryRosterMembers.id })
      .from(entryRosterMembers)
      .innerJoin(playerProfiles, eq(playerProfiles.id, entryRosterMembers.playerProfileId))
      .innerJoin(users, eq(users.id, playerProfiles.userId))
      .where(
        and(
          eq(entryRosterMembers.competitionId, competitionId),
          eq(users.username, username),
          isNull(entryRosterMembers.removedAt),
        ),
      );
    if (row)
      throw new AppError(
        409,
        ErrorCode.PLAYER_ALREADY_ON_ROSTER,
        'This player is already on a roster in this competition',
      );
  }

  private async rosterSize(tx: Tx, entryId: string): Promise<number> {
    const [row] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(entryRosterMembers)
      .where(and(eq(entryRosterMembers.entryId, entryId), isNull(entryRosterMembers.removedAt)));
    return row!.n;
  }

  private async removeRow(
    tx: Tx,
    m: Member,
    byUserId: string | null,
    reason: string,
  ): Promise<void> {
    await tx
      .update(entryRosterMembers)
      .set({ removedAt: this.clock.now(), removedBy: byUserId, removalReason: reason })
      .where(eq(entryRosterMembers.id, m.id));
    await this.revokeCaptainOf(tx, m.id, byUserId, 'removed_from_roster');
  }

  /**
   * The published moment the rosters lock: registration close, or the separately published lock
   * time. It applies even when the lock action itself runs late.
   */
  effectiveLockAt(c: Competition, rules: CompetitionRules): Date {
    return rules.roster?.lock === 'scheduled' && c.rosterLockAt
      ? c.rosterLockAt
      : c.registrationClosesAt;
  }

  private expectEditable(entry: Entry, c: Competition, rules: CompetitionRules): void {
    if (entry.rosterState !== 'editable' || this.clock.now() >= this.effectiveLockAt(c, rules)) {
      throw new AppError(
        409,
        ErrorCode.ROSTER_LOCKED,
        'The roster is locked; staff can make an audited late addition',
      );
    }
  }

  private async revokeCaptain(
    tx: Tx,
    entryId: string,
    byUserId: string | null,
    reason: 'leader_revoked' | 'competition_ended',
  ): Promise<boolean> {
    const rows = await tx
      .update(entryCaptains)
      .set({ revokedAt: this.clock.now(), revokedBy: byUserId, revokeReason: reason })
      .where(and(eq(entryCaptains.entryId, entryId), isNull(entryCaptains.revokedAt)))
      .returning({ id: entryCaptains.id });
    return rows.length > 0;
  }

  private async revokeCaptainOf(
    tx: Tx,
    rosterMemberId: string,
    byUserId: string | null,
    reason: 'departed' | 'removed_from_roster',
  ): Promise<boolean> {
    const rows = await tx
      .update(entryCaptains)
      .set({ revokedAt: this.clock.now(), revokedBy: byUserId, revokeReason: reason })
      .where(and(eq(entryCaptains.rosterMemberId, rosterMemberId), isNull(entryCaptains.revokedAt)))
      .returning({ id: entryCaptains.id });
    return rows.length > 0;
  }

  private translate(err: unknown): unknown {
    const constraint = uniqueViolationConstraint(err);
    if (constraint === 'uq_entry_clan_active') {
      return new AppError(
        409,
        ErrorCode.ALREADY_REGISTERED,
        'This clan is already registered in this competition',
      );
    }
    if (constraint === 'uq_roster_player_competition') {
      return new AppError(
        409,
        ErrorCode.PLAYER_ALREADY_ON_ROSTER,
        'A player is already on a roster in this competition',
      );
    }
    return err;
  }
}

export type { CompetitionRules };
