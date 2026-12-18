import { ORGANIZER_POLICY_VERSION } from '@efp/contracts';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  auditLogs,
  competitions,
  entries,
  organizerProfiles,
  playerProfiles,
  users,
} from '../src/db/schema';
import { Actor, API, enableMfa, MfaActor, moderator, player, verifiedUser } from './fixtures';
import { createHarness, Harness } from './harness';

/** P03-04: individual registration, waiting lists, promotion, check-in and conflicts. */
let h: Harness;
const DAY = 24 * 3_600_000;
const SLUG = 'cairo-open';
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

const rules = (over: Record<string, unknown> = {}) => ({
  format: { type: 'single_elimination' },
  capacity: 8,
  gamesPerEncounter: 1,
  seedingMethod: 'random_draw',
  deadlines: { resultSubmissionHours: 24, noShowMinutes: 15, postponement: 'not_allowed' },
  evidencePolicy: 'screenshot',
  ...over,
});

/** Creates, publishes and opens registration. Returns the manage view. */
async function openCompetition(org: MfaActor, over: Record<string, unknown> = {}) {
  const now = h.clock.now().getTime();
  const created = await post(org, '/competitions', {
    name: 'Cairo Open',
    slug: SLUG,
    entryType: 'individual',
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

async function verify(username: string, verified = true) {
  const [u] = await h.db.select({ id: users.id }).from(users).where(eq(users.username, username));
  await h.db
    .update(playerProfiles)
    .set({ gameIdVerifiedAt: verified ? h.clock.now() : null })
    .where(eq(playerProfiles.userId, u!.id));
}

const register = (a: Actor) => post(a, `/competitions/${SLUG}/entries`);
const version = async (org: Actor) =>
  (await get(`/competitions/${SLUG}/manage`, org)).body.version as number;
const statusOf = async (username: string) => {
  const rows = await h.db
    .select({
      status: entries.status,
      seq: entries.waitlistSeq,
      reason: entries.withdrawReason,
      decision: entries.decisionReason,
    })
    .from(entries)
    .innerJoin(playerProfiles, eq(playerProfiles.id, entries.playerProfileId))
    .innerJoin(users, eq(users.id, playerProfiles.userId))
    .where(eq(users.username, username));
  return rows.at(-1);
};
const actions = async (competitionId: string) =>
  (
    await h.db
      .select({ action: auditLogs.action })
      .from(auditLogs)
      .where(and(eq(auditLogs.targetType, 'competition'), eq(auditLogs.targetId, competitionId)))
      .orderBy(auditLogs.seq)
  ).map((r) => r.action);

describe('registration', () => {
  it('a player registers once; the public list shows the verification status, never the Game ID', async () => {
    const org = await organizer();
    const c = await openCompetition(org);
    const p = await player(h, 'reg_one');
    const res = await register(p);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body).toMatchObject({
      status: 'confirmed',
      waitlistPosition: null,
      player: { username: 'reg_one', gameIdVerified: false },
    });
    const again = await register(p);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('ALREADY_REGISTERED');
    const list = await get(`/competitions/${SLUG}/entries`);
    expect(list.body.confirmed).toHaveLength(1);
    const [profile] = await h.db.select({ gameId: playerProfiles.gameId }).from(playerProfiles);
    expect(list.text).not.toContain(profile!.gameId);
    expect((await get(`/competitions/${SLUG}`)).body.confirmedCount).toBe(1);
    expect(await actions(c.id)).toContain('competition.entry_registered');
    expect((await get(`/competitions/${SLUG}/entries/me`, p)).body.status).toBe('confirmed');
  });

  it('registration is open only inside its window and state', async () => {
    const org = await organizer();
    const now = h.clock.now().getTime();
    await post(org, '/competitions', {
      name: 'Cairo Open',
      slug: SLUG,
      entryType: 'individual',
      visibility: 'public',
      timezone: 'Africa/Cairo',
      registrationOpensAt: new Date(now + DAY).toISOString(),
      registrationClosesAt: new Date(now + 3 * DAY).toISOString(),
      rules: rules(),
    });
    const pub = await post(org, `/competitions/${SLUG}/publish`, { version: 1 });
    const p = await player(h, 'too_early');
    expect((await register(p)).body.code).toBe('REGISTRATION_CLOSED');
    h.clock.advance(DAY);
    await post(org, `/competitions/${SLUG}/open-registration`, { version: pub.body.version });
    expect(
      (
        await post(org, `/competitions/${SLUG}/close-registration`, {
          version: pub.body.version + 1,
        })
      ).body.code,
    ).toBe('COMPETITION_STATE');
    h.clock.advance(2 * DAY);
    // Past the closing time: refused even before staff close it.
    expect((await register(p)).body.code).toBe('REGISTRATION_CLOSED');
    const closed = await post(org, `/competitions/${SLUG}/close-registration`, {
      version: pub.body.version + 1,
    });
    expect(closed.body.status).toBe('registration_closed');
  });

  it('O-122 and the profile gate: a verified Game ID where required, a player profile always', async () => {
    const org = await organizer();
    await openCompetition(org, { isRated: true });
    const unverified = await player(h, 'not_verified');
    const res = await register(unverified);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('GAME_ID_VERIFICATION_REQUIRED');
    await verify('not_verified');
    expect((await register(unverified)).status).toBe(201);
    const noProfile = await verifiedUser(h, 'no_profile');
    expect((await register(noProfile)).body.code).toBe('PROFILE_REQUIRED');
  });

  it('staff and entrant conflicts are refused in both directions', async () => {
    const org = await organizer();
    await openCompetition(org);
    const staffActor = await player(h, 'staff_first');
    expect(
      (
        await post(org, `/competitions/${SLUG}/staff`, {
          username: 'staff_first',
          role: 'referee',
          reason: REASON,
        })
      ).status,
    ).toBe(201);
    expect((await register(staffActor)).body.code).toBe('COMPETITION_STAFF_CONFLICT');
    const entrant = await player(h, 'entrant_first');
    expect((await register(entrant)).status).toBe(201);
    const appoint = await post(org, `/competitions/${SLUG}/staff`, {
      username: 'entrant_first',
      role: 'referee',
      reason: REASON,
    });
    expect(appoint.status).toBe(409);
    expect(appoint.body.code).toBe('COMPETITION_STAFF_CONFLICT');
    // The organizer cannot enter their own competition.
    const profile = await post(org, '/me/player-profile', {
      gameId: 'ORG-GID-0001',
      displayName: 'Organizer',
      countryCode: 'EG',
    });
    expect(profile.status, JSON.stringify(profile.body)).toBe(201);
    expect((await register(org)).body.code).toBe('COMPETITION_STAFF_CONFLICT');
  });
});

describe('capacity and the waiting list', () => {
  it('20 players race for the last place: exactly one confirmed, 19 waitlisted in a stable order', async () => {
    const org = await organizer();
    const c = await openCompetition(org, { rules: rules({ capacity: 2 }) });
    expect((await register(await player(h, 'early_bird'))).status).toBe(201);
    const racers = [];
    for (let i = 0; i < 20; i++) {
      await h.redis.flushdb(); // test setup only: account sign-ups are rate limited per address
      racers.push(await player(h, `racer_${String(i).padStart(2, '0')}`));
    }
    const results = await Promise.all(racers.map((r) => register(r)));
    expect(results.every((r) => r.status === 201)).toBe(true);
    const confirmed = results.filter((r) => r.body.status === 'confirmed');
    const waiting = results.filter((r) => r.body.status === 'waitlisted');
    expect(confirmed).toHaveLength(1);
    expect(waiting).toHaveLength(19);
    const [row] = await h.db.select().from(competitions).where(eq(competitions.id, c.id));
    expect(row!.confirmedCount).toBe(2);
    // Stable order: positions 1..19, no gaps or repeats, same as the order of arrival under the lock.
    const list = (await get(`/competitions/${SLUG}/entries`)).body;
    expect(list.waitlisted.map((e: { waitlistPosition: number }) => e.waitlistPosition)).toEqual(
      Array.from({ length: 19 }, (_, i) => i + 1),
    );
    const seqs = (
      await h.db
        .select({ seq: entries.waitlistSeq })
        .from(entries)
        .where(eq(entries.status, 'waitlisted'))
    )
      .map((r) => r.seq!)
      .sort((a, b) => a - b);
    expect(seqs).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
    // Repeated reads give the same order.
    expect((await get(`/competitions/${SLUG}/entries`)).body.waitlisted).toEqual(list.waitlisted);
  });

  it('without a waiting list, the losers of the race are refused', async () => {
    const org = await organizer();
    await openCompetition(org, {
      rules: rules({ capacity: 2, registration: { approval: 'automatic', waitingList: false } }),
    });
    await register(await player(h, 'first_in'));
    const racers = [];
    for (let i = 0; i < 20; i++) {
      await h.redis.flushdb(); // test setup only: account sign-ups are rate limited per address
      racers.push(await player(h, `nowl_${String(i).padStart(2, '0')}`));
    }
    const results = await Promise.all(racers.map((r) => register(r)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(
      results.filter((r) => r.status === 409 && r.body.code === 'COMPETITION_FULL'),
    ).toHaveLength(19);
  });

  it('a withdrawal promotes the next eligible player; one who is no longer eligible leaves the list', async () => {
    const org = await organizer();
    const c = await openCompetition(org, {
      requiresVerifiedGameId: true,
      rules: rules({ capacity: 2 }),
    });
    const actors: Record<string, Actor> = {};
    for (const u of ['holder_a', 'holder_b', 'wait_c', 'wait_d']) {
      actors[u] = await player(h, u);
      await verify(u);
    }
    const a = actors.holder_a!;
    for (const u of ['holder_a', 'holder_b', 'wait_c', 'wait_d'])
      expect((await register(actors[u]!)).status).toBe(201);
    expect((await statusOf('wait_c'))!.status).toBe('waitlisted');
    // wait_c loses the verified Game ID in the meantime.
    await verify('wait_c', false);
    const out = await post(a, `/competitions/${SLUG}/entries/me/withdraw`, {
      reason: 'Cannot travel',
    });
    expect(out.body.status).toBe('withdrawn');
    expect(await statusOf('wait_c')).toMatchObject({
      status: 'rejected',
      decision: 'No longer eligible: a verified Game ID is required',
    });
    expect((await statusOf('wait_d'))!.status).toBe('confirmed');
    await h.drainJobs();
    const subjects = h.mailer.sent.map((m) => `${m.to}|${m.subject}`);
    expect(subjects).toContain('wait_d@example.com|Cairo Open: your place is confirmed');
    expect(subjects).toContain('wait_c@example.com|Cairo Open: entry not accepted');
    expect(await actions(c.id)).toEqual(
      expect.arrayContaining([
        'competition.entry_withdrawn',
        'competition.entry_dropped_from_waitlist',
        'competition.entry_promoted',
      ]),
    );
    const [row] = await h.db.select().from(competitions).where(eq(competitions.id, c.id));
    expect(row!.confirmedCount).toBe(2);
  });

  it('manual approval: pending until staff decide; approve when full goes to the waiting list', async () => {
    const org = await organizer();
    await openCompetition(org, {
      rules: rules({ capacity: 2, registration: { approval: 'manual', waitingList: true } }),
    });
    const ids: Record<string, string> = {};
    for (const u of ['man_a', 'man_b', 'man_c', 'man_d']) {
      const r = await register(await player(h, u));
      expect(r.body.status).toBe('pending');
      ids[u] = r.body.id;
    }
    expect((await get(`/competitions/${SLUG}`)).body.confirmedCount).toBe(0);
    const outsider = await player(h, 'outsider');
    expect(
      (await post(outsider, `/competitions/${SLUG}/entries/${ids.man_a}/approve`)).status,
    ).toBe(404);
    expect(
      (await post(org, `/competitions/${SLUG}/entries/${ids.man_a}/approve`)).body.status,
    ).toBe('confirmed');
    expect(
      (await post(org, `/competitions/${SLUG}/entries/${ids.man_b}/approve`)).body.status,
    ).toBe('confirmed');
    expect(
      (await post(org, `/competitions/${SLUG}/entries/${ids.man_c}/approve`)).body,
    ).toMatchObject({ status: 'waitlisted', waitlistPosition: 1 });
    const rejected = await post(org, `/competitions/${SLUG}/entries/${ids.man_d}/reject`, {
      reason: 'Not in the invited region',
    });
    expect(rejected.body).toMatchObject({
      status: 'rejected',
      decisionReason: 'Not in the invited region',
    });
    expect((await post(org, `/competitions/${SLUG}/entries/${ids.man_d}/approve`)).body.code).toBe(
      'COMPETITION_STATE',
    );
    const manage = await get(`/competitions/${SLUG}/manage/entries`, org);
    expect(manage.body.items.map((i: { status: string }) => i.status).sort()).toEqual([
      'confirmed',
      'confirmed',
      'rejected',
      'waitlisted',
    ]);
  });

  it('the database refuses overbooking even if the service were bypassed', async () => {
    const org = await organizer();
    await openCompetition(org, { rules: rules({ capacity: 2 }) });
    for (const u of ['db_a', 'db_b', 'db_c']) await register(await player(h, u));
    await expect(
      h.db.execute(sql`UPDATE entries SET status = 'confirmed' WHERE status = 'waitlisted'`),
    ).rejects.toThrow();
  });
});

describe('competition check-in before the draw', () => {
  it('a missing check-in withdraws the entry before any fixture exists, and frees the place for a checked-in waiting player', async () => {
    const org = await organizer();
    const now = h.clock.now().getTime();
    const c = await openCompetition(org, {
      rules: rules({ capacity: 2, entryCheckIn: true }),
      registrationClosesAt: new Date(now + 5 * DAY).toISOString(),
      entryCheckInOpensAt: new Date(now + 6 * DAY).toISOString(),
      entryCheckInClosesAt: new Date(now + 7 * DAY).toISOString(),
    });
    const a = await player(h, 'ci_a');
    const b = await player(h, 'ci_b');
    const w = await player(h, 'ci_wait');
    const late = await player(h, 'ci_late');
    for (const p of [a, b, w, late]) expect((await register(p)).status).toBe(201);
    h.clock.advance(4 * DAY);
    await post(org, `/competitions/${SLUG}/close-registration`, { version: await version(org) });
    expect((await post(a, `/competitions/${SLUG}/entries/me/check-in`)).body.code).toBe(
      'REGISTRATION_CLOSED',
    );
    expect(
      (await post(org, `/competitions/${SLUG}/check-in/open`, { version: await version(org) })).body
        .code,
    ).toBe('COMPETITION_STATE');
    h.clock.advance(DAY);
    expect(
      (await post(org, `/competitions/${SLUG}/check-in/open`, { version: await version(org) })).body
        .status,
    ).toBe('entry_check_in');
    expect(
      (await post(a, `/competitions/${SLUG}/entries/me/check-in`)).body.checkedInAt,
    ).not.toBeNull();
    expect((await post(w, `/competitions/${SLUG}/entries/me/check-in`)).body).toMatchObject({
      status: 'waitlisted',
    });
    // ci_b (confirmed) and ci_late (waiting) do not check in.
    expect(
      (await post(org, `/competitions/${SLUG}/check-in/close`, { version: await version(org) }))
        .body.code,
    ).toBe('COMPETITION_STATE');
    h.clock.advance(DAY);
    const closed = await post(org, `/competitions/${SLUG}/check-in/close`, {
      version: await version(org),
    });
    expect(closed.status, JSON.stringify(closed.body)).toBe(200);
    expect(closed.body.status).toBe('seeding');
    expect(await statusOf('ci_b')).toMatchObject({
      status: 'withdrawn',
      reason: 'Did not check in before the draw',
    });
    expect((await statusOf('ci_wait'))!.status).toBe('confirmed');
    expect((await statusOf('ci_late'))!.status).toBe('waitlisted');
    expect((await statusOf('ci_a'))!.status).toBe('confirmed');
    // No match, no result, no loss: nothing exists for ci_b but the withdrawn entry.
    // (P03-06 added the fixtures table: the check-in close creates no fixture in it.)
    const fixtureRows = await h.db.execute<{ n: string }>(
      sql`SELECT count(*)::text AS n FROM fixtures`,
    );
    expect(fixtureRows.rows[0]!.n).toBe('0');
    await h.drainJobs();
    const notice = h.mailer.sent.find(
      (m) => m.to === 'ci_b@example.com' && m.subject.includes('missing check-in'),
    );
    expect(notice!.text).toContain('no result or loss is recorded');
    expect(await actions(c.id)).toContain('competition.check_in_closed');
  });
});

describe('rule changes and entries', () => {
  async function frozenWithEntries(capacity: number, players: string[]) {
    const org = await organizer();
    const c = await openCompetition(org, { rules: rules({ capacity }) });
    for (const u of players) expect((await register(await player(h, u))).status).toBe(201);
    return { org, c };
  }
  const request = (capacity: number) => ({
    baseVersionNo: 1,
    rules: rules({ capacity }),
    changelog: 'Field change',
    reason: 'Venue capacity changed this week',
    affectedRounds: 'The first round is resized',
    affectedParticipants: 'Players on the waiting list',
  });

  it('capacity can never drop below the confirmed entries', async () => {
    const { org } = await frozenWithEntries(4, ['cap_a', 'cap_b', 'cap_c']);
    const res = await post(org, `/competitions/${SLUG}/rule-exceptions`, request(2));
    expect(res.status).toBe(422);
    expect(res.body.errors['rules.capacity'][0]).toMatch(/3 confirmed/);
    await expect(h.db.execute(sql`UPDATE competitions SET capacity = 2`)).rejects.toThrow();
  });

  it('while a smaller capacity is proposed, new players wait; rejecting it promotes them', async () => {
    const { org } = await frozenWithEntries(4, ['pro_a', 'pro_b']);
    expect((await post(org, `/competitions/${SLUG}/rule-exceptions`, request(2))).status).toBe(201);
    const late = await register(await player(h, 'pro_late'));
    expect(late.body.status).toBe('waitlisted');
    const reviewer = await moderator(h);
    const id = (await h.db.execute<{ id: string }>(sql`SELECT id FROM rule_exceptions`)).rows[0]!
      .id;
    expect(
      (
        await post(reviewer, `/admin/rule-exceptions/${id}/reject`, {
          reason: 'Keep the published four places',
        })
      ).status,
    ).toBe(200);
    expect((await statusOf('pro_late'))!.status).toBe('confirmed');
  });

  it('approved rule changes are announced to every player with an entry before they apply', async () => {
    const { org } = await frozenWithEntries(4, ['ann_a', 'ann_b']);
    expect((await post(org, `/competitions/${SLUG}/rule-exceptions`, request(6))).status).toBe(201);
    const reviewer = await moderator(h);
    const id = (await h.db.execute<{ id: string }>(sql`SELECT id FROM rule_exceptions`)).rows[0]!
      .id;
    const ok = await post(reviewer, `/admin/rule-exceptions/${id}/approve`, {
      reason: 'More stations confirmed',
    });
    expect(ok.body.notices.queued).toBe(3); // organizer and two players
    await h.drainJobs();
    const to = h.mailer.sent
      .filter((m) => m.subject === 'Cairo Open: the rules are changing')
      .map((m) => m.to)
      .sort();
    expect(to).toEqual(['ann_a@example.com', 'ann_b@example.com', 'org_main@example.com']);
    expect((await get(`/competitions/${SLUG}`)).body.capacity).toBe(6);
  });
});

describe('regressions: check-in fairness and late registrations during rule changes', () => {
  async function checkInCompetition(over: Record<string, unknown> = {}) {
    const org = await organizer();
    const now = h.clock.now().getTime();
    const c = await openCompetition(org, {
      rules: rules({ capacity: 4, entryCheckIn: true, ...over }),
      registrationClosesAt: new Date(now + 5 * DAY).toISOString(),
      entryCheckInOpensAt: new Date(now + 6 * DAY).toISOString(),
      entryCheckInClosesAt: new Date(now + 7 * DAY).toISOString(),
    });
    return { org, c, now };
  }

  it('an expired check-in window cannot be opened; a new future window can be published', async () => {
    const { org, now } = await checkInCompetition();
    const p = await player(h, 'exp_a');
    await register(p);
    h.clock.advance(4 * DAY);
    await post(org, `/competitions/${SLUG}/close-registration`, { version: await version(org) });
    h.clock.advance(3 * DAY); // past the whole published window
    const late = await post(org, `/competitions/${SLUG}/check-in/open`, {
      version: await version(org),
    });
    expect(late.status).toBe(409);
    expect(late.body.detail).toMatch(/already passed/);
    expect((await statusOf('exp_a'))!.status).toBe('confirmed');
    const fresh = await h.http
      .patch(`${API}/competitions/${SLUG}`)
      .set('Cookie', org.cookie)
      .send({
        version: await version(org),
        entryCheckInOpensAt: new Date(now + 9 * DAY).toISOString(),
        entryCheckInClosesAt: new Date(now + 11 * DAY).toISOString(),
      });
    expect(fresh.status, JSON.stringify(fresh.body)).toBe(200);
    const noRename = await h.http
      .patch(`${API}/competitions/${SLUG}`)
      .set('Cookie', org.cookie)
      .send({ version: fresh.body.version, name: 'Another name' });
    expect(noRename.body.code).toBe('COMPETITION_STATE');
    h.clock.advance(DAY);
    expect(
      (await post(org, `/competitions/${SLUG}/check-in/open`, { version: fresh.body.version }))
        .status,
    ).toBe(200);
  });

  it('an entry that never had a check-in opportunity keeps its place; staff record attendance with a reason', async () => {
    const { org } = await checkInCompetition({
      registration: { approval: 'manual', waitingList: true },
    });
    const a = await player(h, 'fair_a');
    const b = await player(h, 'fair_b');
    const aId = (await register(a)).body.id;
    const bId = (await register(b)).body.id;
    await post(org, `/competitions/${SLUG}/entries/${aId}/approve`);
    h.clock.advance(4 * DAY);
    await post(org, `/competitions/${SLUG}/close-registration`, { version: await version(org) });
    h.clock.advance(DAY);
    await post(org, `/competitions/${SLUG}/check-in/open`, { version: await version(org) });
    h.clock.advance(DAY); // the window has closed
    // fair_b is approved only now: it never had the chance to check in.
    expect((await post(org, `/competitions/${SLUG}/entries/${bId}/approve`)).body.status).toBe(
      'confirmed',
    );
    const closed = await post(org, `/competitions/${SLUG}/check-in/close`, {
      version: await version(org),
    });
    expect(closed.status, JSON.stringify(closed.body)).toBe(200);
    expect((await statusOf('fair_a'))!.status).toBe('withdrawn'); // had the chance, did not check in
    expect((await statusOf('fair_b'))!.status).toBe('confirmed'); // never had it: kept
    const [log] = await h.db
      .select({ metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(eq(auditLogs.action, 'competition.check_in_closed'));
    expect(
      (log!.metadata as { keptWithoutCheckInOpportunity: string[] }).keptWithoutCheckInOpportunity,
    ).toEqual([bId]);
    const recorded = await post(org, `/competitions/${SLUG}/entries/${bId}/confirm-attendance`, {
      reason: 'Approved after the window closed',
    });
    expect(recorded.status, JSON.stringify(recorded.body)).toBe(200);
    expect(recorded.body.checkedInAt).not.toBeNull();
    const [row] = await h.db.select().from(entries).where(eq(entries.id, bId));
    expect(row).toMatchObject({ checkInNote: 'Approved after the window closed' });
    expect(row!.checkInConfirmedBy).not.toBeNull();
  });

  it('attendance cannot be recorded for an entry that had the chance', async () => {
    const { org } = await checkInCompetition();
    const p = await player(h, 'had_chance');
    const id = (await register(p)).body.id;
    h.clock.advance(4 * DAY);
    await post(org, `/competitions/${SLUG}/close-registration`, { version: await version(org) });
    h.clock.advance(DAY);
    await post(org, `/competitions/${SLUG}/check-in/open`, { version: await version(org) });
    const res = await post(org, `/competitions/${SLUG}/entries/${id}/confirm-attendance`, {
      reason: 'Asked us to check them in',
    });
    expect(res.status).toBe(409);
    expect(res.body.detail).toMatch(/had the chance/);
  });

  it('a player who registers after approval but before the change applies is notified first, once', async () => {
    const org = await organizer();
    await openCompetition(org, { rules: rules({ capacity: 4 }) });
    await register(await player(h, 'early_one'));
    expect(
      (
        await post(org, `/competitions/${SLUG}/rule-exceptions`, {
          baseVersionNo: 1,
          rules: rules({ capacity: 6 }),
          changelog: 'Two more places',
          reason: 'Venue capacity changed this week',
          affectedRounds: 'The first round is resized',
          affectedParticipants: 'Everyone registered',
        })
      ).status,
    ).toBe(201);
    const reviewer = await moderator(h);
    // The account exists already (creating one runs the job queue in tests).
    await h.redis.flushdb();
    const late = await player(h, 'late_one');
    const id = (await h.db.execute<{ id: string }>(sql`SELECT id FROM rule_exceptions`)).rows[0]!
      .id;
    expect(
      (
        await post(reviewer, `/admin/rule-exceptions/${id}/approve`, {
          reason: 'More stations confirmed',
        })
      ).body.notices.queued,
    ).toBe(2);
    // Registers while the approved change is waiting for its notices.
    expect((await register(late)).status).toBe(201);
    await h.drainJobs();
    const to = h.mailer.sent
      .filter((m) => m.subject === 'Cairo Open: the rules are changing')
      .map((m) => m.to)
      .sort();
    expect(to, JSON.stringify(to)).toEqual([
      'early_one@example.com',
      'late_one@example.com',
      'org_main@example.com',
    ]);
    expect((await get(`/competitions/${SLUG}`)).body.capacity).toBe(6);
    const notices = await h.db.execute<{ n: string }>(
      sql`SELECT count(*)::text AS n FROM rule_exception_notices`,
    );
    expect(notices.rows[0]!.n).toBe('3');
    const [log] = await h.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'competition.rule_notices_reconciled'));
    expect(log!.metadata).toMatchObject({ added: 1 });
  });
});
