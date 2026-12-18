import { ORGANIZER_POLICY_VERSION } from '@efp/contracts';
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  auditLogs,
  clanMemberships,
  clans,
  competitions,
  entries,
  entryCaptains,
  entryClanSnapshots,
  entryRosterDepartures,
  entryRosterMembers,
  organizerProfiles,
  playerProfiles,
  users,
} from '../src/db/schema';
import { EntryService } from '../src/modules/competitions/entry.service';
import { Actor, API, enableMfa, MfaActor, player, verifiedUser } from './fixtures';
import { createHarness, Harness } from './harness';

/** P03-05: clan registration, rosters, the lock, captains, departures (O-6, O-9, O-13, O-122). */
let h: Harness;
const DAY = 24 * 3_600_000;
const SLUG = 'clan-cup';
const REASON = 'Checked against the published rules';

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

const post = (a: Actor, path: string, body: unknown = {}) =>
  h.http
    .post(`${API}${path}`)
    .set('Cookie', a.cookie)
    .send(body as object);
const get = (path: string, a?: Actor) => {
  const r = h.http.get(`${API}${path}`);
  return a ? r.set('Cookie', a.cookie) : r;
};

async function organizer(username = 'org_main'): Promise<MfaActor> {
  await h.redis.flushdb();
  const actor = await enableMfa(h, await verifiedUser(h, username));
  expect(
    (await post(actor, '/me/organizer/policy', { version: ORGANIZER_POLICY_VERSION })).status,
  ).toBe(204);
  const [u] = await h.db.select({ id: users.id }).from(users).where(eq(users.username, username));
  await h.db
    .update(organizerProfiles)
    .set({ tier: 'verified', verifiedAt: h.clock.now() })
    .where(eq(organizerProfiles.userId, u!.id));
  return actor;
}

const players = new Map<string, Actor>();
async function person(username: string): Promise<Actor> {
  await h.redis.flushdb();
  const a = await player(h, username);
  players.set(username, a);
  return a;
}
async function profileId(username: string): Promise<string> {
  const [p] = await h.db
    .select({ id: playerProfiles.id })
    .from(playerProfiles)
    .innerJoin(users, eq(users.id, playerProfiles.userId))
    .where(eq(users.username, username));
  return p!.id;
}

/** A clan set up directly in the database (the clan flows have their own tests). */
async function clan(
  tag: string,
  leader: string,
  coLeaders: string[] = [],
  members: string[] = [],
): Promise<Record<string, Actor>> {
  const out: Record<string, Actor> = {};
  for (const u of [leader, ...coLeaders, ...members]) out[u] = await person(u);
  const [row] = await h.db
    .insert(clans)
    .values({
      name: `${tag} Clan`,
      tag,
      description: 'A clan',
      contactUrl: 'https://example.com/clan',
    })
    .returning({ id: clans.id });
  const add = async (u: string, role: 'leader' | 'co_leader' | 'member') =>
    h.db.insert(clanMemberships).values({ clanId: row!.id, playerId: await profileId(u), role });
  await add(leader, 'leader');
  for (const u of coLeaders) await add(u, 'co_leader');
  for (const u of members) await add(u, 'member');
  return out;
}

async function joinClan(tag: string, username: string) {
  const [c] = await h.db.select({ id: clans.id }).from(clans).where(eq(clans.tag, tag));
  await h.db
    .insert(clanMemberships)
    .values({ clanId: c!.id, playerId: await profileId(username), role: 'member' });
}

const rules = (roster: Record<string, unknown> = {}) => ({
  format: { type: 'single_elimination' },
  capacity: 8,
  gamesPerEncounter: 1,
  seedingMethod: 'random_draw',
  deadlines: { resultSubmissionHours: 24, noShowMinutes: 15, postponement: 'not_allowed' },
  evidencePolicy: 'screenshot',
  roster: { min: 2, max: 4, lock: 'registration_close', lateAdditions: 1, ...roster },
});

async function openClanCompetition(org: MfaActor, over: Record<string, unknown> = {}) {
  const now = h.clock.now().getTime();
  const created = await post(org, '/competitions', {
    name: 'Clan Cup',
    slug: SLUG,
    entryType: 'clan',
    visibility: 'public',
    timezone: 'Africa/Cairo',
    registrationOpensAt: new Date(now + DAY).toISOString(),
    registrationClosesAt: new Date(now + 5 * DAY).toISOString(),
    rules: rules(),
    ...over,
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const pub = await post(org, `/competitions/${SLUG}/publish`, { version: 1 });
  expect(pub.status, JSON.stringify(pub.body)).toBe(200);
  h.clock.advance(DAY);
  const open = await post(org, `/competitions/${SLUG}/open-registration`, {
    version: pub.body.version,
  });
  expect(open.status, JSON.stringify(open.body)).toBe(200);
  return open.body;
}

const version = async (org: Actor) =>
  (await get(`/competitions/${SLUG}/manage`, org)).body.version as number;
const registerClan = (a: Actor, clanTag: string, roster: string[]) =>
  post(a, `/competitions/${SLUG}/clan-entries`, { clanTag, roster });
async function closeRegistration(org: MfaActor) {
  h.clock.advance(4 * DAY);
  const res = await post(org, `/competitions/${SLUG}/close-registration`, {
    version: await version(org),
  });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
}
const rosterRows = async (entryId: string) =>
  h.db
    .select({ m: entryRosterMembers, username: users.username, departure: entryRosterDepartures })
    .from(entryRosterMembers)
    .innerJoin(playerProfiles, eq(playerProfiles.id, entryRosterMembers.playerProfileId))
    .innerJoin(users, eq(users.id, playerProfiles.userId))
    .leftJoin(
      entryRosterDepartures,
      eq(entryRosterDepartures.rosterMemberId, entryRosterMembers.id),
    )
    .where(eq(entryRosterMembers.entryId, entryId));
const activeCaptain = async (entryId: string) => {
  const [row] = await h.db
    .select({ username: users.username })
    .from(entryCaptains)
    .innerJoin(entryRosterMembers, eq(entryRosterMembers.id, entryCaptains.rosterMemberId))
    .innerJoin(playerProfiles, eq(playerProfiles.id, entryRosterMembers.playerProfileId))
    .innerJoin(users, eq(users.id, playerProfiles.userId))
    .where(and(eq(entryCaptains.entryId, entryId), isNull(entryCaptains.revokedAt)));
  return row?.username ?? null;
};
const actions = async (competitionId: string) =>
  (
    await h.db
      .select({ action: auditLogs.action })
      .from(auditLogs)
      .where(and(eq(auditLogs.targetType, 'competition'), eq(auditLogs.targetId, competitionId)))
      .orderBy(auditLogs.seq)
  ).map((r) => r.action);

describe('clan registration', () => {
  it('a leader registers the clan with a roster; members and outsiders cannot; no Game ID in public', async () => {
    const org = await organizer();
    await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', ['tgu_co'], ['karim', 'tgu_m2', 'tgu_m3']);
    await person('outsider');

    expect((await registerClan(t.karim!, 'TGU', ['karim', 'tgu_m2'])).status).toBe(403);
    const tooSmall = await registerClan(t.tgu_lead!, 'TGU', ['karim']);
    expect(tooSmall.status).toBe(422);
    const notMember = await registerClan(t.tgu_lead!, 'TGU', ['karim', 'outsider']);
    expect(notMember.status).toBe(422);
    expect(notMember.body.errors).toHaveProperty(['roster.outsider']);

    const res = await registerClan(t.tgu_lead!, 'TGU', ['karim', 'tgu_m2', 'tgu_m3']);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body).toMatchObject({
      status: 'confirmed',
      player: null,
      clan: { tag: 'TGU' },
      rosterState: 'editable',
    });
    expect(res.body.roster).toHaveLength(3);

    const again = await registerClan(t.tgu_co!, 'TGU', ['tgu_m2', 'tgu_m3']);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('ALREADY_REGISTERED');

    const pub = await get(`/competitions/${SLUG}/entries`);
    expect(pub.status).toBe(200);
    expect(JSON.stringify(pub.body)).not.toMatch(/GID-/);
    expect(pub.body.confirmed[0].roster[0]).toHaveProperty('gameIdVerified');
  });

  it('a verified Game ID is required on every roster member when the competition asks for it (O-122)', async () => {
    const org = await organizer();
    await openClanCompetition(org, { requiresVerifiedGameId: true });
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'tgu_m2']);
    const res = await registerClan(t.tgu_lead!, 'TGU', ['karim', 'tgu_m2']);
    expect(res.status).toBe(422);
    expect(res.body.errors['roster.karim']).toEqual(['a verified Game ID is required']);
  });

  it('two officials registering the same clan at once create exactly one entry', async () => {
    const org = await organizer();
    await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', ['tgu_co'], ['karim', 'tgu_m2']);
    const [a, b] = await Promise.all([
      registerClan(t.tgu_lead!, 'TGU', ['karim', 'tgu_m2']),
      registerClan(t.tgu_co!, 'TGU', ['karim', 'tgu_m2']),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await h.db.select().from(entries)).toHaveLength(1);
    expect(await h.db.select().from(entryRosterMembers)).toHaveLength(2);
  });
});

describe('roster editing before the lock', () => {
  it('concurrent additions never pass the maximum, and the same player is claimed once', async () => {
    const org = await organizer();
    await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', ['tgu_co'], ['mem1', 'mem2', 'mem3', 'mem4', 'mem5']);
    const entry = (await registerClan(t.tgu_lead!, 'TGU', ['mem1', 'mem2', 'mem3'])).body;
    const path = `/competitions/${SLUG}/clan-entries/${entry.id}/roster`;

    // Same player, two officials at once: one wins, the other is told he is already on it.
    const [x, y] = await Promise.all([
      post(t.tgu_lead!, path, { username: 'mem4' }),
      post(t.tgu_co!, path, { username: 'mem4' }),
    ]);
    expect([x.status, y.status].sort(), JSON.stringify([x.body, y.body])).toEqual([200, 409]);
    expect([x.body.code, y.body.code]).toContain('PLAYER_ALREADY_ON_ROSTER');

    // Roster now 4 = max; nothing more fits.
    const full = await post(t.tgu_co!, path, { username: 'mem5' });
    expect(full.status).toBe(422);

    // Remove one, then two concurrent additions for one place: exactly one fits.
    expect((await post(t.tgu_co!, `${path}/remove`, { username: 'mem4' })).status).toBe(200);
    await joinClan('TGU', (await person('mem6')) && 'mem6');
    const [p, q] = await Promise.all([
      post(t.tgu_lead!, path, { username: 'mem5' }),
      post(t.tgu_co!, path, { username: 'mem6' }),
    ]);
    expect([p.status, q.status].sort()).toEqual([200, 422]);
    const live = (await rosterRows(entry.id)).filter((r) => r.m.removedAt === null);
    expect(live).toHaveLength(4);
    // Removed rows stay, marked, and cannot be deleted.
    await expect(h.db.delete(entryRosterMembers)).rejects.toThrow();
  });

  it('a player who leaves before the lock simply leaves the roster and may play for another clan', async () => {
    const org = await organizer();
    const c = await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2', 'mem3']);
    const n = await clan('NRD', 'nrd_lead', [], ['nrd1']);
    const entry = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2', 'mem3'])).body;
    expect((await post(t.karim!, '/clans/TGU/leave')).status).toBe(204);
    const rows = await rosterRows(entry.id);
    expect(rows.find((r) => r.username === 'karim')!.m.removalReason).toBe('Left the clan');
    await joinClan('NRD', 'karim');
    const res = await registerClan(n.nrd_lead!, 'NRD', ['nrd1', 'karim']);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(await actions(c.id)).toContain('competition.roster_removed');
  });
});

describe('the roster lock', () => {
  it('locks at registration close: ineligible members removed with a reason, snapshot taken (O-6), short rosters incomplete', async () => {
    const org = await organizer();
    const c = await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2', 'mem3']);
    const n = await clan('NRD', 'nrd_lead', [], ['nrd1', 'nrd2']);
    const tgu = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2', 'mem3'])).body;
    const nrd = (await registerClan(n.nrd_lead!, 'NRD', ['nrd1', 'nrd2'])).body;
    // n2's account is suspended before the lock.
    await h.db.update(users).set({ status: 'disabled' }).where(eq(users.username, 'nrd2'));

    await closeRegistration(org);

    const tguView = (await get(`/competitions/${SLUG}/manage/entries`, org)).body.items.find(
      (e: { id: string }) => e.id === tgu.id,
    );
    expect(tguView.rosterState).toBe('locked');
    expect(tguView.roster.every((m: { locked: boolean }) => m.locked)).toBe(true);
    const [snap] = await h.db
      .select()
      .from(entryClanSnapshots)
      .where(eq(entryClanSnapshots.entryId, tgu.id));
    expect(snap).toMatchObject({ clanTag: 'TGU', clanName: 'TGU Clan' });

    // A clan renamed later still shows the snapshot.
    await h.db.update(clans).set({ name: 'Renamed Clan' }).where(eq(clans.tag, 'TGU'));
    const pub = (await get(`/competitions/${SLUG}/entries`)).body;
    expect(pub.confirmed.find((e: { id: string }) => e.id === tgu.id).clan.name).toBe('TGU Clan');

    const [nrdRow] = await h.db.select().from(entries).where(eq(entries.id, nrd.id));
    expect(nrdRow!.rosterState).toBe('incomplete');
    expect(nrdRow!.status).toBe('confirmed'); // no automatic forfeit or withdrawal
    const n2 = (await rosterRows(nrd.id)).find((r) => r.username === 'nrd2')!;
    expect(n2.m.removalReason).toMatch(/^Not eligible at the roster lock/);

    // Editing after the lock is refused; the snapshot cannot be rewritten.
    const locked = await post(t.tgu_lead!, `/competitions/${SLUG}/clan-entries/${tgu.id}/roster`, {
      username: 'mem2',
    });
    expect(locked.body.code).toBe('ROSTER_LOCKED');
    await expect(
      h.db
        .update(entryRosterMembers)
        .set({ displayNameAtLock: 'Rewritten' })
        .where(eq(entryRosterMembers.entryId, tgu.id)),
    ).rejects.toThrow();

    // An audited late addition within the published limit completes NRD.
    await joinClan('NRD', (await person('nrd3')) && 'nrd3');
    const late = await post(org, `/competitions/${SLUG}/clan-entries/${nrd.id}/late-addition`, {
      username: 'nrd3',
      reason: REASON,
    });
    expect(late.status, JSON.stringify(late.body)).toBe(200);
    expect(late.body.rosterState).toBe('locked');
    expect(
      late.body.roster.find((m: { username: string }) => m.username === 'nrd3').lateAddition,
    ).toBe(true);
    await joinClan('NRD', (await person('nrd4')) && 'nrd4');
    const second = await post(org, `/competitions/${SLUG}/clan-entries/${nrd.id}/late-addition`, {
      username: 'nrd4',
      reason: REASON,
    });
    expect(second.body.code).toBe('ROSTER_LOCKED');
    // A clan official cannot make a late addition.
    expect(
      (
        await post(n.nrd_lead!, `/competitions/${SLUG}/clan-entries/${nrd.id}/late-addition`, {
          username: 'nrd4',
          reason: REASON,
        })
      ).status,
    ).toBe(404);
    expect(await actions(c.id)).toEqual(
      expect.arrayContaining([
        'competition.roster_removed_at_lock',
        'competition.roster_late_addition',
      ]),
    );
  });

  it('staff withdraw an incomplete entry with a reason; a complete one cannot be withdrawn that way', async () => {
    const org = await organizer();
    await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2']);
    const n = await clan('NRD', 'nrd_lead', [], ['nrd1', 'nrd2']);
    const tgu = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2'])).body;
    const nrd = (await registerClan(n.nrd_lead!, 'NRD', ['nrd1', 'nrd2'])).body;
    await h.db.update(users).set({ status: 'disabled' }).where(eq(users.username, 'nrd2'));
    await closeRegistration(org);
    const path = (id: string) => `/competitions/${SLUG}/clan-entries/${id}/staff-withdraw`;
    expect((await post(org, path(tgu.id), { reason: REASON })).status).toBe(409);
    const res = await post(org, path(nrd.id), { reason: REASON });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.status).toBe('withdrawn');
  });

  it('a member leaving while the lock runs ends either removed or with a departure record, never both or neither', async () => {
    for (let round = 0; round < 3; round += 1) {
      await h.reset();
      const org = await organizer();
      await openClanCompetition(org);
      const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2', 'mem3']);
      const entry = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2', 'mem3'])).body;
      h.clock.advance(4 * DAY);
      const v = await version(org);
      const [close, leave] = await Promise.all([
        post(org, `/competitions/${SLUG}/close-registration`, { version: v }),
        post(t.karim!, '/clans/TGU/leave'),
      ]);
      expect(close.status, JSON.stringify(close.body)).toBe(200);
      expect(leave.status).toBe(204);
      const karim = (await rosterRows(entry.id)).find((r) => r.username === 'karim')!;
      const removed = karim.m.removedAt !== null;
      const departed = karim.departure !== null;
      expect(removed !== departed).toBe(true);
      if (departed) expect(karim.m.lockedAt).not.toBeNull();
    }
  });
});

describe('captains and departures', () => {
  it('the TGU example: the captain leaves after the lock (plan §8.4)', async () => {
    const org = await organizer();
    const c = await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', ['tgu_co'], ['karim', 'mem2', 'mem3']);
    const n = await clan('NRD', 'nrd_lead', [], ['nrd1', 'nrd2']);
    const tgu = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2', 'mem3'])).body;
    await registerClan(n.nrd_lead!, 'NRD', ['nrd1', 'nrd2']);
    const captainPath = `/competitions/${SLUG}/clan-entries/${tgu.id}/captain`;
    // Only the leader appoints (O-13).
    expect((await post(t.tgu_co!, captainPath, { username: 'karim' })).status).toBe(403);
    expect((await post(t.tgu_lead!, captainPath, { username: 'karim' })).status).toBe(200);
    expect(await activeCaptain(tgu.id)).toBe('karim');
    await closeRegistration(org);
    const before = (await rosterRows(tgu.id)).map((r) => ({ ...r.m }));

    // 1. One transaction: membership ends, departure recorded, captain revoked, audited.
    expect((await post(t.karim!, '/clans/TGU/leave')).status).toBe(204);
    const after = await rosterRows(tgu.id);
    const karim = after.find((r) => r.username === 'karim')!;
    expect(karim.departure).toMatchObject({ kind: 'left', kickReason: null });
    expect(await activeCaptain(tgu.id)).toBeNull();
    const [revoked] = await h.db
      .select()
      .from(entryCaptains)
      .where(eq(entryCaptains.entryId, tgu.id));
    expect(revoked!.revokeReason).toBe('departed');
    // The locked snapshot is unchanged.
    expect(after.map((r) => r.m)).toEqual(before);
    expect(await actions(c.id)).toContain('competition.roster_departure');
    // The public roster still lists him, marked as departed.
    const pub = (await get(`/competitions/${SLUG}/entries`)).body.confirmed.find(
      (e: { id: string }) => e.id === tgu.id,
    );
    expect(pub.roster.find((m: { username: string }) => m.username === 'karim')).toMatchObject({
      departed: { kind: 'left' },
      captain: false,
    });

    // 5. He may join another clan but cannot be added to any entry of this competition.
    await joinClan('NRD', 'karim');
    const nrd = (await get(`/competitions/${SLUG}/manage/entries`, org)).body.items.find(
      (e: { clan: { tag: string } }) => e.clan.tag === 'NRD',
    );
    const late = await post(org, `/competitions/${SLUG}/clan-entries/${nrd.id}/late-addition`, {
      username: 'karim',
      reason: REASON,
    });
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('PLAYER_ALREADY_ON_ROSTER');

    // TGU has no captain until its leader appoints one from the locked roster; not Karim.
    expect((await post(t.tgu_lead!, captainPath, { username: 'karim' })).status).toBe(409);
    expect((await post(t.tgu_lead!, captainPath, { username: 'mem2' })).status).toBe(200);
    expect(await activeCaptain(tgu.id)).toBe('mem2');
    // He is no longer a rule-change recipient; his clan's leader still is.
    const recipients = await h.app.get(EntryService).activeEntrantUserIds(c.id, h.db);
    const idOf = async (u: string) =>
      (await h.db.select({ id: users.id }).from(users).where(eq(users.username, u)))[0]!.id;
    expect(recipients).not.toContain(await idOf('karim'));
    expect(recipients).toEqual(
      expect.arrayContaining([
        await idOf('tgu_lead'),
        await idOf('tgu_co'),
        await idOf('mem2'),
        await idOf('nrd1'),
      ]),
    );
  });

  it('kicking a member of a locked roster needs a reason; the kick is documented', async () => {
    const org = await organizer();
    await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2', 'mem3']);
    const tgu = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2', 'mem3'])).body;
    expect(
      (
        await post(t.tgu_lead!, `/competitions/${SLUG}/clan-entries/${tgu.id}/captain`, {
          username: 'mem3',
        })
      ).status,
    ).toBe(200);
    await closeRegistration(org);
    const bare = await post(t.tgu_lead!, '/clans/TGU/members/mem3/kick');
    expect(bare.status).toBe(422);
    expect(bare.body.code).toBe('KICK_REASON_REQUIRED');
    // Nothing changed: still a member and still captain.
    expect(await activeCaptain(tgu.id)).toBe('mem3');
    const res = await post(t.tgu_lead!, '/clans/TGU/members/mem3/kick', {
      reason: 'Repeated no-shows in clan training',
    });
    expect(res.status).toBe(204);
    const m3 = (await rosterRows(tgu.id)).find((r) => r.username === 'mem3')!;
    expect(m3.departure).toMatchObject({
      kind: 'kicked',
      kickReason: 'Repeated no-shows in clan training',
    });
    expect(await activeCaptain(tgu.id)).toBeNull();
  });

  it('the captain checks the clan in; a departed captain cannot', async () => {
    const org = await organizer();
    const now = h.clock.now().getTime();
    await openClanCompetition(org, {
      rules: { ...rules(), entryCheckIn: true },
      entryCheckInOpensAt: new Date(now + 6 * DAY).toISOString(),
      entryCheckInClosesAt: new Date(now + 7 * DAY).toISOString(),
    });
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2', 'mem3']);
    const tgu = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2', 'mem3'])).body;
    await post(t.tgu_lead!, `/competitions/${SLUG}/clan-entries/${tgu.id}/captain`, {
      username: 'karim',
    });
    await closeRegistration(org);
    h.clock.advance(DAY);
    const opened = await post(org, `/competitions/${SLUG}/check-in/open`, {
      version: await version(org),
    });
    expect(opened.status, JSON.stringify(opened.body)).toBe(200);
    const path = `/competitions/${SLUG}/clan-entries/${tgu.id}/check-in`;
    expect((await post(t.mem2!, path)).status).toBe(403);
    await post(t.karim!, '/clans/TGU/leave');
    expect((await post(t.karim!, path)).status).toBe(403);
    await post(t.tgu_lead!, `/competitions/${SLUG}/clan-entries/${tgu.id}/captain`, {
      username: 'mem2',
    });
    const res = await post(t.mem2!, path);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.checkedInAt).not.toBeNull();
  });
});

describe('staff conflicts in both directions', () => {
  it('roster members and clan officials cannot be staff, and staff cannot be on a roster or register', async () => {
    const org = await organizer();
    await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', ['tgu_co'], ['karim', 'mem2', 'mem3']);
    const n = await clan('NRD', 'nrd_lead', [], ['nrd1', 'nrd2', 'nrd_ref']);
    await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2']);
    const staff = (username: string) =>
      post(org, `/competitions/${SLUG}/staff`, { username, role: 'referee', reason: REASON });
    for (const u of ['karim', 'tgu_co', 'tgu_lead']) {
      const res = await staff(u);
      expect(res.status, u).toBe(409);
      expect(res.body.code).toBe('COMPETITION_STAFF_CONFLICT');
    }
    // m3 is in TGU but not on the roster and not an official: may be staff.
    expect((await staff('mem3')).status).toBe(201);
    expect((await staff('nrd_ref')).status).toBe(201);
    const blocked = await registerClan(n.nrd_lead!, 'NRD', ['nrd1', 'nrd_ref']);
    expect(blocked.status).toBe(422);
    expect(blocked.body.errors['roster.nrd_ref']).toBeDefined();
    expect((await staff('nrd_lead')).status).toBe(201);
    const officialIsStaff = await registerClan(n.nrd_lead!, 'NRD', ['nrd1', 'nrd2']);
    expect(officialIsStaff.status).toBe(409);
  });
});

describe('the published roster deadline', () => {
  it('registration-close lock: editing stops at the published time even if the close is late; O-9 applies from then', async () => {
    const org = await organizer();
    await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2', 'mem3', 'mem4']);
    const n = await clan('NRD', 'nrd_lead', [], ['nrd1', 'nrd2']);
    const tgu = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2', 'mem3'])).body;
    await registerClan(n.nrd_lead!, 'NRD', ['nrd1', 'nrd2']);
    h.clock.advance(4 * DAY); // past registration close; the organizer has not closed yet
    const path = `/competitions/${SLUG}/clan-entries/${tgu.id}/roster`;
    const add = await post(t.tgu_lead!, path, { username: 'mem4' });
    expect(add.status).toBe(409);
    expect(add.body.code).toBe('ROSTER_LOCKED');
    const remove = await post(t.tgu_lead!, `${path}/remove`, { username: 'mem3' });
    expect(remove.body.code).toBe('ROSTER_LOCKED');
    // A kick after the published time needs a reason, like after the lock.
    const bare = await post(t.tgu_lead!, '/clans/TGU/members/mem3/kick');
    expect(bare.body.code).toBe('KICK_REASON_REQUIRED');
    // Karim leaves now: his row stays, with a departure record.
    expect((await post(t.karim!, '/clans/TGU/leave')).status).toBe(204);
    let karim = (await rosterRows(tgu.id)).find((r) => r.username === 'karim')!;
    expect(karim.m.removedAt).toBeNull();
    expect(karim.departure).toMatchObject({ kind: 'left' });

    const res = await post(org, `/competitions/${SLUG}/close-registration`, {
      version: await version(org),
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    karim = (await rosterRows(tgu.id)).find((r) => r.username === 'karim')!;
    expect(karim.m.lockedAt).not.toBeNull();
    expect(karim.m.clanRoleAtLock).toBe('member');
    const [row] = await h.db.select().from(entries).where(eq(entries.id, tgu.id));
    expect(row!.rosterState).toBe('locked');
    // He cannot represent NRD in this competition.
    await joinClan('NRD', 'karim');
    const nrd = (await get(`/competitions/${SLUG}/manage/entries`, org)).body.items.find(
      (e: { clan: { tag: string } }) => e.clan.tag === 'NRD',
    );
    const late = await post(org, `/competitions/${SLUG}/clan-entries/${nrd.id}/late-addition`, {
      username: 'karim',
      reason: REASON,
    });
    expect(late.body.code).toBe('PLAYER_ALREADY_ON_ROSTER');
  });

  it('scheduled lock: editing continues after close until the published lock time, then stops before the lock action', async () => {
    const org = await organizer();
    const now = h.clock.now().getTime();
    await openClanCompetition(org, {
      rules: rules({ lock: 'scheduled' }),
      rosterLockAt: new Date(now + 6 * DAY).toISOString(),
    });
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2', 'mem3', 'mem4']);
    const tgu = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2'])).body;
    await closeRegistration(org); // now = +5 days
    const path = `/competitions/${SLUG}/clan-entries/${tgu.id}/roster`;
    expect((await post(t.tgu_lead!, path, { username: 'mem3' })).status).toBe(200);
    h.clock.advance(DAY); // the published lock time; the lock action has not run
    const late = await post(t.tgu_lead!, path, { username: 'mem4' });
    expect(late.body.code).toBe('ROSTER_LOCKED');
    expect((await post(t.karim!, '/clans/TGU/leave')).status).toBe(204);
    const lock = await post(org, `/competitions/${SLUG}/lock-rosters`, {
      version: await version(org),
    });
    expect(lock.status, JSON.stringify(lock.body)).toBe(200);
    const rows = await rosterRows(tgu.id);
    expect(
      rows
        .filter((r) => r.m.lockedAt !== null)
        .map((r) => r.username)
        .sort(),
    ).toEqual(['karim', 'mem2', 'mem3']);
    expect(rows.find((r) => r.username === 'karim')!.departure).not.toBeNull();
  });
});

describe('releasing roster reservations', () => {
  it('a clan withdrawn before the lock frees its players, keeps the history, and they can register again', async () => {
    const org = await organizer();
    const c = await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2']);
    const n = await clan('NRD', 'nrd_lead', [], ['nrd1']);
    const tgu = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2'])).body;
    await post(t.tgu_lead!, `/competitions/${SLUG}/clan-entries/${tgu.id}/captain`, {
      username: 'karim',
    });
    const w = await post(t.tgu_lead!, `/competitions/${SLUG}/clan-entries/${tgu.id}/withdraw`, {
      reason: 'Not enough players this month',
    });
    expect(w.status, JSON.stringify(w.body)).toBe(200);
    const rows = await rosterRows(tgu.id);
    expect(rows).toHaveLength(2);
    expect(
      rows.every((r) => r.m.removalReason === 'Entry withdrawn: Not enough players this month'),
    ).toBe(true);
    expect(await activeCaptain(tgu.id)).toBeNull();
    expect(await actions(c.id)).toContain('competition.entry_withdrawn');
    // The same clan registers again with the same players.
    const again = await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2']);
    expect(again.status, JSON.stringify(again.body)).toBe(201);
    // Withdraw again; Karim moves to NRD and plays for it.
    await post(t.tgu_lead!, `/competitions/${SLUG}/clan-entries/${again.body.id}/withdraw`, {});
    await post(t.karim!, '/clans/TGU/leave');
    await joinClan('NRD', 'karim');
    const nrd = await registerClan(n.nrd_lead!, 'NRD', ['nrd1', 'karim']);
    expect(nrd.status, JSON.stringify(nrd.body)).toBe(201);
  });

  it('a rejected clan entry frees its players', async () => {
    const org = await organizer();
    await openClanCompetition(org, {
      rules: { ...rules(), registration: { approval: 'manual', waitingList: true } },
    });
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2']);
    const tgu = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2'])).body;
    expect(tgu.status).toBe('pending');
    const r = await post(org, `/competitions/${SLUG}/entries/${tgu.id}/reject`, { reason: REASON });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const rows = await rosterRows(tgu.id);
    expect(rows.every((x) => x.m.removalReason === `Entry rejected: ${REASON}`)).toBe(true);
    expect((await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2'])).status).toBe(201);
  });

  it('a withdrawal after the lock keeps the locked restrictions (O-9)', async () => {
    const org = await organizer();
    await openClanCompetition(org);
    const t = await clan('TGU', 'tgu_lead', [], ['karim', 'mem2']);
    const n = await clan('NRD', 'nrd_lead', [], ['nrd1', 'nrd2']);
    const tgu = (await registerClan(t.tgu_lead!, 'TGU', ['karim', 'mem2'])).body;
    const nrd = (await registerClan(n.nrd_lead!, 'NRD', ['nrd1', 'nrd2'])).body;
    await h.db.update(users).set({ status: 'disabled' }).where(eq(users.username, 'mem2'));
    await closeRegistration(org);
    const w = await post(org, `/competitions/${SLUG}/clan-entries/${tgu.id}/staff-withdraw`, {
      reason: REASON,
    });
    expect(w.status, JSON.stringify(w.body)).toBe(200);
    const karim = (await rosterRows(tgu.id)).find((r) => r.username === 'karim')!;
    expect(karim.m.removedAt).toBeNull();
    expect(karim.m.lockedAt).not.toBeNull();
    await post(t.karim!, '/clans/TGU/leave');
    await joinClan('NRD', 'karim');
    const late = await post(org, `/competitions/${SLUG}/clan-entries/${nrd.id}/late-addition`, {
      username: 'karim',
      reason: REASON,
    });
    expect(late.body.code).toBe('PLAYER_ALREADY_ON_ROSTER');
  });
});

void competitions;
void players;
