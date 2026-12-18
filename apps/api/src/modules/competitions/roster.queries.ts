import type { RosterMemberItem } from '@efp/contracts';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { DbExecutor } from '../../db/db.module';
import {
  clanMemberships,
  entryCaptains,
  entryRosterDepartures,
  entryRosterMembers,
  playerProfiles,
  users,
} from '../../db/schema';

/**
 * Current rosters of clan entries, by entry id. Removed rows are left out; departed members stay,
 * marked. After the lock the snapshot fields are shown (O-6), never live values. No Game ID.
 */
export async function rostersOf(
  executor: DbExecutor,
  entryIds: string[],
): Promise<Map<string, RosterMemberItem[]>> {
  const out = new Map<string, RosterMemberItem[]>();
  if (entryIds.length === 0) return out;
  const rows = await executor
    .select({
      m: entryRosterMembers,
      username: users.username,
      displayName: playerProfiles.displayName,
      verifiedAt: playerProfiles.gameIdVerifiedAt,
      liveRole: clanMemberships.role,
      departure: entryRosterDepartures,
      captainId: entryCaptains.id,
    })
    .from(entryRosterMembers)
    .innerJoin(playerProfiles, eq(playerProfiles.id, entryRosterMembers.playerProfileId))
    .innerJoin(users, eq(users.id, playerProfiles.userId))
    .leftJoin(
      clanMemberships,
      and(
        eq(clanMemberships.playerId, entryRosterMembers.playerProfileId),
        isNull(clanMemberships.leftAt),
      ),
    )
    .leftJoin(
      entryRosterDepartures,
      eq(entryRosterDepartures.rosterMemberId, entryRosterMembers.id),
    )
    .leftJoin(
      entryCaptains,
      and(eq(entryCaptains.rosterMemberId, entryRosterMembers.id), isNull(entryCaptains.revokedAt)),
    )
    .where(and(inArray(entryRosterMembers.entryId, entryIds), isNull(entryRosterMembers.removedAt)))
    .orderBy(entryRosterMembers.addedAt, users.username);
  for (const r of rows) {
    const locked = r.m.lockedAt !== null;
    const item: RosterMemberItem = {
      username: r.username,
      displayName: locked ? r.m.displayNameAtLock! : r.displayName,
      gameIdVerified: locked ? r.m.gameIdVerifiedAtLock! : r.verifiedAt !== null,
      clanRole: locked ? r.m.clanRoleAtLock! : (r.liveRole ?? 'member'),
      captain: r.captainId !== null,
      locked,
      lateAddition: r.m.lateAddition,
      departed: r.departure
        ? { kind: r.departure.kind, at: r.departure.departedAt.toISOString() }
        : null,
    };
    const list = out.get(r.m.entryId) ?? [];
    list.push(item);
    out.set(r.m.entryId, list);
  }
  return out;
}
