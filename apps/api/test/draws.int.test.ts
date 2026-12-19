import { ORGANIZER_POLICY_VERSION } from '@efp/contracts';
import { and, eq, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  clanMemberships,
  clans,
  draws,
  entries,
  fixtures,
  organizerProfiles,
  playerProfiles,
  stages,
  users,
} from '../src/db/schema';
import { RoleService } from '../src/modules/access/role.service';
import { planDraw } from '../src/modules/competitions/draw-builder';
import {
  Actor,
  API,
  enableMfa,
  MfaActor,
  moderator,
  nextTotp,
  player,
  verifiedUser,
  staff as platformStaff,
} from './fixtures';
import { createHarness, Harness } from './harness';

/** P03-06: seeding, reproducible draws, fixtures, byes, redraws. */
let h: Harness;
const DAY = 24 * 3_600_000;
const SLUG = 'draw-cup';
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

const actors = new Map<string, Actor>();
async function person(username: string): Promise<Actor> {
  await h.redis.flushdb();
  const a = await player(h, username);
  actors.set(username, a);
  return a;
}

const baseRules = (over: Record<string, unknown> = {}) => ({
  format: { type: 'single_elimination' },
  capacity: 16,
  gamesPerEncounter: 1,
  seedingMethod: 'random_draw',
  deadlines: { resultSubmissionHours: 24, noShowMinutes: 15, postponement: 'not_allowed' },
  evidencePolicy: 'screenshot',
  ...over,
});

const version = async (org: Actor) =>
  (await get(`/competitions/${SLUG}/manage`, org)).body.version as number;

/** Opens registration, registers `count` players, closes and starts seeding. */
async function seedingCompetition(
  org: MfaActor,
  count: number,
  rules: Record<string, unknown> = {},
  over: Record<string, unknown> = {},
) {
  const now = h.clock.now().getTime();
  const created = await post(org, '/competitions', {
    name: 'Draw Cup',
    slug: SLUG,
    entryType: 'individual',
    visibility: 'public',
    timezone: 'Africa/Cairo',
    registrationOpensAt: new Date(now + DAY).toISOString(),
    registrationClosesAt: new Date(now + 5 * DAY).toISOString(),
    rules: baseRules(rules),
    ...over,
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const pub = await post(org, `/competitions/${SLUG}/publish`, { version: 1 });
  expect(pub.status, JSON.stringify(pub.body)).toBe(200);
  h.clock.advance(DAY);
  expect(
    (await post(org, `/competitions/${SLUG}/open-registration`, { version: pub.body.version }))
      .status,
  ).toBe(200);
  const players: Actor[] = [];
  for (let i = 1; i <= count; i += 1) {
    const p = await person(`entrant${String(i).padStart(2, '0')}`);
    expect((await post(p, `/competitions/${SLUG}/entries`)).status).toBe(201);
    players.push(p);
  }
  h.clock.advance(4 * DAY);
  expect(
    (await post(org, `/competitions/${SLUG}/close-registration`, { version: await version(org) }))
      .status,
  ).toBe(200);
  const s = await post(org, `/competitions/${SLUG}/start-seeding`, {
    version: await version(org),
  });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  return players;
}

const schedule = () => ({
  startsAt: new Date(h.clock.now().getTime() + DAY).toISOString(),
  roundHours: 48,
});
async function publishSeeds(org: MfaActor) {
  const res = await post(org, `/competitions/${SLUG}/seeds/publish`, {
    version: await version(org),
  });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}
const runDraw = async (org: MfaActor, requestKey = randomUUID()) =>
  post(org, `/competitions/${SLUG}/draw`, {
    version: await version(org),
    requestKey,
    schedule: schedule(),
  });

async function stepUp(a: MfaActor) {
  expect((await post(a, '/auth/step-up', { code: nextTotp(h, a.secret) })).status).toBe(204);
}

/** Recomputes a stored revision from its published inputs and randomness. */
function recompute(
  stage: { draws: { inputs: unknown; randomness: string; revision: number }[] },
  stageIds: string[],
  revision: number,
) {
  const d = stage.draws.find((x) => x.revision === revision)!;
  const planned = planDraw(d.inputs as never, d.randomness, stageIds, () => 'x');
  return planned.map((p) =>
    p.fixtures
      .map((f) => [f.key, f.round, f.groupNo, f.position, f.homeEntryId, f.awayEntryId, f.status])
      .sort(byPos),
  );
}
const byPos = (a: unknown[], b: unknown[]) =>
  (a[1] as number) - (b[1] as number) ||
  (a[2] as number) - (b[2] as number) ||
  (a[3] as number) - (b[3] as number);
const shape = (
  fx: {
    key: string;
    round: number;
    groupNo: number;
    position: number;
    home: string | null;
    away: string | null;
    status: string;
  }[],
) => fx.map((f) => [f.key, f.round, f.groupNo, f.position, f.home, f.away, f.status]).sort(byPos);

describe('seeding', () => {
  it('manual seeds need a reason, must be 1..s, and are frozen once published', async () => {
    const org = await organizer();
    await seedingCompetition(org, 4, { seedingMethod: 'manual' });
    const ids = (await h.db.select({ id: entries.id }).from(entries)).map((e) => e.id).sort();
    const bad = await post(org, `/competitions/${SLUG}/seeds`, {
      version: await version(org),
      seeds: [
        { entryId: ids[0], seed: 1 },
        { entryId: ids[1], seed: 3 },
      ],
      reason: REASON,
    });
    expect(bad.status).toBe(400);
    const ok = await post(org, `/competitions/${SLUG}/seeds`, {
      version: await version(org),
      seeds: [
        { entryId: ids[2], seed: 1 },
        { entryId: ids[0], seed: 2 },
      ],
      reason: REASON,
    });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    // The draw refuses unpublished seeds.
    const early = await runDraw(org);
    expect(early.status).toBe(422);
    expect(early.body.errors.seeds).toContain('the seeds are not published');
    await publishSeeds(org);
    const late = await post(org, `/competitions/${SLUG}/seeds`, {
      version: await version(org),
      seeds: [],
      reason: REASON,
    });
    expect(late.body.code).toBe('SEEDS_PUBLISHED');
    const pub = (await get(`/competitions/${SLUG}/draw`)).body;
    expect(pub.seeds).toEqual([
      { entryId: ids[2], seed: 1 },
      { entryId: ids[0], seed: 2 },
    ]);
    const drawn = await runDraw(org);
    expect(drawn.status, JSON.stringify(drawn.body)).toBe(200);
    // Seeds 1 and 2 take the two byes of a 4-entry... no byes with 4; they are kept apart until the final.
    const fx = drawn.body.stages[0].fixtures.filter((f: { round: number }) => f.round === 1);
    const sides = fx.map((f: { home: string; away: string }) => [f.home, f.away]);
    expect(sides.some((s: string[]) => s.includes(ids[2]!) && s.includes(ids[0]!))).toBe(false);
  });
});

describe('the draw', () => {
  it('13-entry knockout: three byes, five first-round fixtures, twelve played, reproducible', async () => {
    const org = await organizer();
    await seedingCompetition(org, 13);
    await publishSeeds(org);
    const res = await runDraw(org);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const [stage] = res.body.stages;
    expect(stage.type).toBe('single_elimination');
    expect(stage.authoritativeDrawRevision).toBe(1);
    const fx = stage.fixtures as {
      key: string;
      round: number;
      groupNo: number;
      position: number;
      home: string | null;
      away: string | null;
      status: string;
      homeSource: Record<string, unknown>;
      awaySource: Record<string, unknown>;
      windowOpensAt: string;
      windowClosesAt: string;
    }[];
    const byes = fx.filter((f) => f.status === 'bye');
    expect(byes).toHaveLength(3);
    for (const b of byes) {
      expect(b.away).toBeNull();
      expect(b.awaySource).toEqual({ bye: true });
    }
    expect(fx.filter((f) => f.round === 1 && f.status === 'scheduled')).toHaveLength(5);
    expect(fx.filter((f) => f.status !== 'bye')).toHaveLength(12);
    // A bye's entry is already placed in round 2; the other side waits for a winner.
    const r2 = fx.filter((f) => f.round === 2);
    expect(r2).toHaveLength(4);
    for (const b of byes) {
      const next = r2.find((f) => f.home === b.home || f.away === b.home);
      expect(next).toBeDefined();
    }
    expect(r2.filter((f) => f.status === 'awaiting_sources').length).toBeGreaterThan(0);
    // Windows: round n is [start + (n−1)·48h, start + n·48h), in UTC.
    const start = Date.parse(fx.find((f) => f.round === 1)!.windowOpensAt);
    for (const f of fx) {
      expect(Date.parse(f.windowOpensAt)).toBe(start + (f.round - 1) * 48 * 3_600_000);
      expect(f.windowClosesAt.endsWith('Z')).toBe(true);
    }
    // Recompute from the published inputs and randomness.
    expect(recompute(stage, [stage.id], 1)[0]).toEqual(shape(fx));
    const stored = await h.db.select().from(draws);
    expect(stored).toHaveLength(1);
    expect(stored[0]!.randomness).toMatch(/^[0-9a-f]{64}$/);
    // No result, score or win was created for a bye: fixtures carry none.
    await expect(h.db.update(draws).set({ algorithm: 'x' })).rejects.toThrow();
    await expect(h.db.delete(fixtures)).rejects.toThrow();
  });

  it('five-entry league: ten fixtures over five rounds, one rest each, balanced home and away', async () => {
    const org = await organizer();
    await seedingCompetition(org, 5, { format: { type: 'round_robin', legs: 1 } });
    await publishSeeds(org);
    const res = await runDraw(org);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const [stage] = res.body.stages;
    const fx = stage.fixtures as { round: number; home: string; away: string; status: string }[];
    expect(fx).toHaveLength(10);
    expect(new Set(fx.map((f) => f.round)).size).toBe(5);
    const homes = new Map<string, number>();
    for (const f of fx) homes.set(f.home, (homes.get(f.home) ?? 0) + 1);
    expect([...homes.values()]).toEqual([2, 2, 2, 2, 2]);
    expect(stage.draws[0].result.rests).toHaveLength(5);
    expect(fx.every((f) => f.status === 'scheduled')).toBe(true);
    expect(recompute(stage, [stage.id], 1)[0]).toEqual(shape(stage.fixtures));
  });

  it('groups then knockout: group places feed the crossover, never two of one group first', async () => {
    const org = await organizer();
    await seedingCompetition(org, 8, {
      format: {
        type: 'groups_knockout',
        groupCount: 2,
        groupLegs: 1,
        qualifiersPerGroup: 2,
        groupDraw: 'snake',
      },
    });
    await publishSeeds(org);
    const res = await runDraw(org);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const [groups, knockout] = res.body.stages;
    expect(groups.type).toBe('groups');
    expect(knockout.type).toBe('knockout');
    // Two groups of four: six fixtures each.
    expect(groups.fixtures.filter((f: { groupNo: number }) => f.groupNo === 1)).toHaveLength(6);
    expect(groups.fixtures.filter((f: { groupNo: number }) => f.groupNo === 2)).toHaveLength(6);
    // A1 v B2 and B1 v A2, both waiting for their groups; the final waits for winners.
    const first = knockout.fixtures.filter((f: { round: number }) => f.round === 4);
    expect(
      first.map((f: { homeSource: unknown; awaySource: unknown }) => [f.homeSource, f.awaySource]),
    ).toEqual([
      [{ group_rank: [groups.id, 1, 1] }, { group_rank: [groups.id, 2, 2] }],
      [{ group_rank: [groups.id, 2, 1] }, { group_rank: [groups.id, 1, 2] }],
    ]);
    expect(
      knockout.fixtures.every((f: { status: string }) => f.status === 'awaiting_sources'),
    ).toBe(true);
    // The knockout's windows follow the group rounds.
    expect(Math.min(...knockout.fixtures.map((f: { round: number }) => f.round))).toBe(4);
    const recomputed = recompute(groups, [groups.id, knockout.id], 1);
    expect(recomputed[0]).toEqual(shape(groups.fixtures));
  });

  it('a crossover that would pair one group twice in the first round is refused when published', async () => {
    const org = await organizer();
    const now = h.clock.now().getTime();
    const res = await post(org, '/competitions', {
      name: 'Draw Cup',
      slug: SLUG,
      entryType: 'individual',
      visibility: 'public',
      timezone: 'Africa/Cairo',
      registrationOpensAt: new Date(now + DAY).toISOString(),
      registrationClosesAt: new Date(now + 5 * DAY).toISOString(),
      rules: baseRules({
        format: {
          type: 'groups_knockout',
          groupCount: 2,
          groupLegs: 1,
          qualifiersPerGroup: 2,
          groupDraw: 'snake',
          crossoverSeedOrder: [
            { group: 1, rank: 1 },
            { group: 2, rank: 1 },
            { group: 2, rank: 2 },
            { group: 1, rank: 2 },
          ],
        },
      }),
    });
    expect(res.status).toBe(422);
    expect(res.body.errors['rules.format.crossoverSeedOrder'][0]).toMatch(/first round/);
  });

  it('concurrent draw requests draw once; a retried request returns the same draw', async () => {
    const org = await organizer();
    await seedingCompetition(org, 6);
    await publishSeeds(org);
    const v = await version(org);
    const key = randomUUID();
    const body = (k: string) => ({ version: v, requestKey: k, schedule: schedule() });
    const results = await Promise.all([
      post(org, `/competitions/${SLUG}/draw`, body(key)),
      post(org, `/competitions/${SLUG}/draw`, body(key)),
      post(org, `/competitions/${SLUG}/draw`, body(randomUUID())),
      post(org, `/competitions/${SLUG}/draw`, body(randomUUID())),
    ]);
    const ok = results.filter((r) => r.status === 200);
    expect(await h.db.select().from(draws)).toHaveLength(1);
    expect(await h.db.select().from(stages)).toHaveLength(1);
    const [drawRow] = await h.db.select().from(draws);
    // Both requests with the drawing key succeed with the same draw; any other key is refused.
    for (const r of results) {
      if (r.status === 200) expect(r.body.stages[0].draws[0].randomness).toBe(drawRow!.randomness);
      else expect(r.status).toBe(409);
    }
    expect(ok.length).toBeGreaterThanOrEqual(1);
    const live = await h.db.select().from(fixtures).where(isNull(fixtures.retiredAt));
    const positions = new Set(live.map((f) => `${f.round}:${f.groupNo}:${f.position}`));
    expect(positions.size).toBe(live.length);
    // The same key later returns the stored draw without drawing again.
    const again = await post(org, `/competitions/${SLUG}/draw`, body(drawRow!.requestKey));
    expect(again.status).toBe(200);
    expect(await h.db.select().from(draws)).toHaveLength(1);
    // A duplicate fixture position is refused by the database.
    const f = live[0]!;
    await expect(
      h.db.insert(fixtures).values({ ...f, id: randomUUID(), key: 'dup', version: 1 }),
    ).rejects.toThrow();
  });

  it('refuses to draw before check-in is complete and while entries are undecided or ineligible', async () => {
    const org = await organizer();
    await seedingCompetition(
      org,
      3,
      { registration: { approval: 'automatic', waitingList: true } },
      { requiresVerifiedGameId: false },
    );
    await publishSeeds(org);
    // An entrant's account is disabled after registration.
    await h.db.update(users).set({ status: 'disabled' }).where(eq(users.username, 'entrant02'));
    const res = await runDraw(org);
    expect(res.status).toBe(422);
    const [e2] = await h.db
      .select({ id: entries.id })
      .from(entries)
      .innerJoin(playerProfiles, eq(playerProfiles.id, entries.playerProfileId))
      .innerJoin(users, eq(users.id, playerProfiles.userId))
      .where(eq(users.username, 'entrant02'));
    expect(res.body.errors[`entries.${e2!.id}`]).toEqual(['the account is not active']);
    expect(await h.db.select().from(stages)).toHaveLength(0);
  });
});

describe('redraws', () => {
  it('need a request and another person’s step-up decision; retire the old fixtures; at most two', async () => {
    const org = await organizer();
    await seedingCompetition(org, 8);
    await publishSeeds(org);
    const first = await runDraw(org);
    expect(first.status).toBe(200);
    const reviewer = await moderator(h);

    // Nobody redraws alone: the organizer has no redraw route, and cannot decide.
    const req = await post(org, `/competitions/${SLUG}/redraw-requests`, {
      reason: 'The schedule announced was wrong',
    });
    expect(req.status, JSON.stringify(req.body)).toBe(201);
    const dup = await post(org, `/competitions/${SLUG}/redraw-requests`, {
      reason: 'Second pending request',
    });
    expect(dup.status).toBe(409);
    expect(
      (await post(org, `/admin/redraw-requests/${req.body.id}/approve`, { reason: REASON })).status,
    ).toBe(403);
    // Step-up is required (the code given when two-step was turned on has expired).
    h.clock.advance(11 * 60_000);
    const noStep = await post(reviewer, `/admin/redraw-requests/${req.body.id}/approve`, {
      reason: REASON,
    });
    expect(noStep.status).toBe(403);
    await stepUp(reviewer);
    const ok = await post(reviewer, `/admin/redraw-requests/${req.body.id}/approve`, {
      reason: REASON,
    });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);

    const view = (await get(`/competitions/${SLUG}/draw`)).body;
    const [stage] = view.stages;
    expect(stage.authoritativeDrawRevision).toBe(2);
    expect(
      stage.draws.map((d: { revision: number; authoritative: boolean }) => [
        d.revision,
        d.authoritative,
      ]),
    ).toEqual([
      [1, false],
      [2, true],
    ]);
    expect(stage.draws[1].redrawReason).toBe('The schedule announced was wrong');
    // Same published inputs, new randomness.
    expect(stage.draws[1].inputs).toEqual(stage.draws[0].inputs);
    expect(stage.draws[1].randomness).not.toBe(stage.draws[0].randomness);
    const all = await h.db.select().from(fixtures);
    const retired = all.filter((f) => f.drawRevision === 1);
    expect(retired.every((f) => f.status === 'retired' && f.retiredByRevision === 2)).toBe(true);
    expect(stage.fixtures.every((f: { drawRevision: number }) => f.drawRevision === 2)).toBe(true);
    expect(recompute(stage, [stage.id], 2)[0]).toEqual(shape(stage.fixtures));
    // A retired fixture cannot come back.
    await expect(
      h.db.update(fixtures).set({ status: 'scheduled' }).where(eq(fixtures.id, retired[0]!.id)),
    ).rejects.toThrow();

    // Second redraw (revision 3), then the limit.
    const req2 = await post(org, `/competitions/${SLUG}/redraw-requests`, {
      reason: 'Entrant list corrected by staff',
    });
    await stepUp(reviewer);
    expect(
      (await post(reviewer, `/admin/redraw-requests/${req2.body.id}/approve`, { reason: REASON }))
        .status,
    ).toBe(200);
    const third = await post(org, `/competitions/${SLUG}/redraw-requests`, {
      reason: 'Trying for better pairings',
    });
    expect(third.status).toBe(409);
    expect(third.body.code).toBe('REDRAW_LIMIT');
    const live = await h.db.select().from(fixtures).where(isNull(fixtures.retiredAt));
    expect(new Set(live.map((f) => f.drawRevision))).toEqual(new Set([3]));
  });

  it('a redraw retires the byes of the old revision too; only the new revision is live (13 entries)', async () => {
    const org = await organizer();
    await seedingCompetition(org, 13);
    await publishSeeds(org);
    expect((await runDraw(org)).status).toBe(200);
    const oldByes = await h.db.select().from(fixtures).where(eq(fixtures.status, 'bye'));
    expect(oldByes).toHaveLength(3);
    const reviewer = await moderator(h);
    const req = await post(org, `/competitions/${SLUG}/redraw-requests`, {
      reason: 'The entry list was corrected before play',
    });
    await stepUp(reviewer);
    const ok = await post(reviewer, `/admin/redraw-requests/${req.body.id}/approve`, {
      reason: REASON,
    });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const all = await h.db.select().from(fixtures);
    const old = all.filter((f) => f.drawRevision === 1);
    expect(old).toHaveLength(15);
    expect(old.every((f) => f.status === 'retired' && f.retiredByRevision === 2)).toBe(true);
    const current = all.filter((f) => f.retiredAt === null);
    expect(current.every((f) => f.drawRevision === 2)).toBe(true);
    expect(current.filter((f) => f.status === 'bye')).toHaveLength(3);
    const [stage] = (await get(`/competitions/${SLUG}/draw`)).body.stages;
    expect(stage.authoritativeDrawRevision).toBe(2);
    expect(stage.fixtures).toHaveLength(15);
    // A final or void fixture still never changes status (trigger), and a live bye only retires.
    await expect(
      h.db
        .update(fixtures)
        .set({ status: 'scheduled' })
        .where(eq(fixtures.id, current.find((f) => f.status === 'bye')!.id)),
    ).rejects.toThrow();
  });

  it('a rejected request changes nothing', async () => {
    const org = await organizer();
    await seedingCompetition(org, 4);
    await publishSeeds(org);
    await runDraw(org);
    const reviewer = await moderator(h);
    const req = await post(org, `/competitions/${SLUG}/redraw-requests`, {
      reason: 'We would like another draw',
    });
    const res = await post(reviewer, `/admin/redraw-requests/${req.body.id}/reject`, {
      reason: REASON,
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('rejected');
    expect(await h.db.select().from(draws)).toHaveLength(1);
  });
});

describe('clan draws', () => {
  async function clanCompetition(org: MfaActor, scheduledLock = false) {
    const now = h.clock.now().getTime();
    const created = await post(org, '/competitions', {
      name: 'Clan Draw',
      slug: SLUG,
      entryType: 'clan',
      visibility: 'public',
      timezone: 'Africa/Cairo',
      registrationOpensAt: new Date(now + DAY).toISOString(),
      registrationClosesAt: new Date(now + 5 * DAY).toISOString(),
      ...(scheduledLock ? { rosterLockAt: new Date(now + 7 * DAY).toISOString() } : {}),
      rules: baseRules({
        gamesPerEncounter: 2,
        roster: {
          min: 2,
          max: 4,
          lock: scheduledLock ? 'scheduled' : 'registration_close',
          lateAdditions: 1,
        },
      }),
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const pub = await post(org, `/competitions/${SLUG}/publish`, { version: 1 });
    h.clock.advance(DAY);
    await post(org, `/competitions/${SLUG}/open-registration`, { version: pub.body.version });
  }
  async function clan(tag: string, members: string[]) {
    for (const u of members) await person(u);
    const [row] = await h.db
      .insert(clans)
      .values({
        name: `${tag} Clan`,
        tag,
        description: 'A clan',
        contactUrl: 'https://example.com/c',
      })
      .returning({ id: clans.id });
    for (const [i, u] of members.entries()) {
      const [p] = await h.db
        .select({ id: playerProfiles.id })
        .from(playerProfiles)
        .innerJoin(users, eq(users.id, playerProfiles.userId))
        .where(eq(users.username, u));
      await h.db
        .insert(clanMemberships)
        .values({ clanId: row!.id, playerId: p!.id, role: i === 0 ? 'leader' : 'member' });
    }
  }
  const loginAgain = async (u: string) => actors.get(u)!;

  it('invalid rosters block the draw until resolved: unlocked, incomplete, or too few eligible players', async () => {
    const org = await organizer();
    await clanCompetition(org, true);
    await clan('TGU', ['tgu_lead', 'karim', 'tgu_m2']);
    await clan('NRD', ['nrd_lead', 'nrd_m1', 'nrd_m2']);
    // Register directly through the API as the leaders.
    const regT = await post(await loginAgain('tgu_lead'), `/competitions/${SLUG}/clan-entries`, {
      clanTag: 'TGU',
      roster: ['karim', 'tgu_m2'],
    });
    expect(regT.status, JSON.stringify(regT.body)).toBe(201);
    const regN = await post(await loginAgain('nrd_lead'), `/competitions/${SLUG}/clan-entries`, {
      clanTag: 'NRD',
      roster: ['nrd_m1', 'nrd_m2'],
    });
    expect(regN.status).toBe(201);
    h.clock.advance(4 * DAY);
    await post(org, `/competitions/${SLUG}/close-registration`, { version: await version(org) });
    await post(org, `/competitions/${SLUG}/start-seeding`, { version: await version(org) });
    await publishSeeds(org);
    // The scheduled lock has not passed and has not run.
    let res = await runDraw(org);
    expect(res.status).toBe(422);
    expect(res.body.errors[`entries.${regT.body.id}`]).toContain('the roster is not locked');
    expect(res.body.errors.rosters).toEqual(['the roster lock time has not passed']);
    h.clock.advance(2 * DAY);
    expect(
      (await post(org, `/competitions/${SLUG}/lock-rosters`, { version: await version(org) }))
        .status,
    ).toBe(200);
    // A locked player leaves: two games per encounter now need more than TGU has.
    expect((await post(await loginAgain('karim'), '/clans/TGU/leave')).status).toBe(204);
    res = await runDraw(org);
    expect(res.status).toBe(422);
    expect(res.body.errors[`entries.${regT.body.id}`]).toEqual([
      '1 eligible roster players; 2 needed',
    ]);
    expect(res.body.errors[`entries.${regN.body.id}`]).toBeUndefined();
    expect(await h.db.select().from(stages)).toHaveLength(0);
  });
});

describe('PR #12 corrections', () => {
  async function openOnly(
    org: MfaActor,
    rules: Record<string, unknown>,
    over: Record<string, unknown> = {},
  ) {
    const now = h.clock.now().getTime();
    const created = await post(org, '/competitions', {
      name: 'Draw Cup',
      slug: SLUG,
      entryType: 'individual',
      visibility: 'public',
      timezone: 'Africa/Cairo',
      registrationOpensAt: new Date(now + DAY).toISOString(),
      registrationClosesAt: new Date(now + 5 * DAY).toISOString(),
      rules: baseRules(rules),
      ...over,
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const pub = await post(org, `/competitions/${SLUG}/publish`, { version: 1 });
    h.clock.advance(DAY);
    await post(org, `/competitions/${SLUG}/open-registration`, { version: pub.body.version });
  }
  const register = async (u: string) => {
    const r = await post(await person(u), `/competitions/${SLUG}/entries`);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    return r.body.id as string;
  };

  it('a published format the confirmed entries cannot fill is refused before anything is written', async () => {
    const org = await organizer();
    const groups = {
      format: {
        type: 'groups_knockout',
        groupCount: 2,
        groupLegs: 1,
        qualifiersPerGroup: 3,
        groupDraw: 'snake',
      },
      capacity: 8,
    };
    await seedingCompetition(org, 5, groups);
    await publishSeeds(org);
    const res = await runDraw(org);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('DRAW_NOT_READY');
    expect(res.body.errors.format[0]).toMatch(
      /^5 confirmed entries cannot fill the published format: every group needs more than 3 entries/,
    );
    expect(await h.db.select().from(stages)).toHaveLength(0);
    expect(await h.db.select().from(draws)).toHaveLength(0);
    expect(await h.db.select().from(fixtures)).toHaveLength(0);
    // The published rules are unchanged.
    const view = (await get(`/competitions/${SLUG}/manage`, org)).body;
    expect(JSON.stringify(view)).toContain('"qualifiersPerGroup":3');
  });

  it('without check-in: seeding waits for pending registrations, then the draw runs', async () => {
    const org = await organizer();
    await openOnly(org, { registration: { approval: 'manual', waitingList: true } });
    const a = await register('pend_a');
    const b = await register('pend_b');
    const c = await register('pend_c');
    expect((await post(org, `/competitions/${SLUG}/entries/${a}/approve`)).status).toBe(200);
    expect((await post(org, `/competitions/${SLUG}/entries/${b}/approve`)).status).toBe(200);
    h.clock.advance(4 * DAY);
    await post(org, `/competitions/${SLUG}/close-registration`, { version: await version(org) });
    const blocked = await post(org, `/competitions/${SLUG}/start-seeding`, {
      version: await version(org),
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body.errors.entries).toEqual([c]);
    // Still decidable after the close.
    expect(
      (await post(org, `/competitions/${SLUG}/entries/${c}/reject`, { reason: REASON })).status,
    ).toBe(200);
    const s = await post(org, `/competitions/${SLUG}/start-seeding`, {
      version: await version(org),
    });
    expect(s.status, JSON.stringify(s.body)).toBe(200);
    await publishSeeds(org);
    expect((await runDraw(org)).status).toBe(200);
  });

  it('with check-in: the close waits for pending registrations, then the draw runs', async () => {
    const org = await organizer();
    const now = h.clock.now().getTime();
    await openOnly(
      org,
      { registration: { approval: 'manual', waitingList: true }, entryCheckIn: true },
      {
        entryCheckInOpensAt: new Date(now + 6 * DAY).toISOString(),
        entryCheckInClosesAt: new Date(now + 7 * DAY).toISOString(),
      },
    );
    const a = await register('ci_a');
    const b = await register('ci_b');
    const c = await register('ci_c');
    await post(org, `/competitions/${SLUG}/entries/${a}/approve`);
    await post(org, `/competitions/${SLUG}/entries/${b}/approve`);
    h.clock.advance(4 * DAY);
    await post(org, `/competitions/${SLUG}/close-registration`, { version: await version(org) });
    h.clock.advance(DAY);
    expect(
      (await post(org, `/competitions/${SLUG}/check-in/open`, { version: await version(org) }))
        .status,
    ).toBe(200);
    for (const u of ['ci_a', 'ci_b']) {
      expect((await post(actors.get(u)!, `/competitions/${SLUG}/entries/me/check-in`)).status).toBe(
        200,
      );
    }
    h.clock.advance(DAY);
    const blocked = await post(org, `/competitions/${SLUG}/check-in/close`, {
      version: await version(org),
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body.errors.entries).toEqual([c]);
    // Approved after the window: it never had a check-in opportunity, so it is kept, and staff
    // record its attendance before the draw.
    expect((await post(org, `/competitions/${SLUG}/entries/${c}/approve`)).body.status).toBe(
      'confirmed',
    );
    const closed = await post(org, `/competitions/${SLUG}/check-in/close`, {
      version: await version(org),
    });
    expect(closed.status, JSON.stringify(closed.body)).toBe(200);
    expect(closed.body.status).toBe('seeding');
    await publishSeeds(org);
    const early = await runDraw(org);
    expect(early.body.errors[`entries.${c}`]).toEqual(['has not checked in']);
    expect(
      (await post(org, `/competitions/${SLUG}/entries/${c}/confirm-attendance`, { reason: REASON }))
        .status,
    ).toBe(200);
    const drawn = await runDraw(org);
    expect(drawn.status, JSON.stringify(drawn.body)).toBe(200);
  });

  it('a redraw is decided by nobody connected to the competition, even with reviewer permissions', async () => {
    const org = await organizer();
    await seedingCompetition(org, 4);
    const ref = await moderator(h, 'mod_referee');
    const appointed = await post(org, `/competitions/${SLUG}/staff`, {
      username: 'mod_referee',
      role: 'referee',
      reason: REASON,
    });
    expect(appointed.status, JSON.stringify(appointed.body)).toBe(201);
    await publishSeeds(org);
    await runDraw(org);
    await h.app.get(RoleService).grant('org_main', 'moderator', null);
    const req = await post(org, `/competitions/${SLUG}/redraw-requests`, {
      reason: 'The schedule announced was wrong',
    });
    expect(req.status).toBe(201);
    for (const who of [org, ref]) {
      await stepUp(who);
      const res = await post(who, `/admin/redraw-requests/${req.body.id}/approve`, {
        reason: REASON,
      });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('REVIEWER_CONFLICT');
    }
    const outside = await platformStaff(h, 'mod_outside', 'moderator');
    await stepUp(outside);
    const ok = await post(outside, `/admin/redraw-requests/${req.body.id}/approve`, {
      reason: REASON,
    });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.status).toBe('approved');
  });
});
