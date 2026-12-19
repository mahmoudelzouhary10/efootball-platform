import { ORGANIZER_POLICY_VERSION } from '@efp/contracts';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  advancementLedger,
  clanMemberships,
  clans,
  competitions,
  entries,
  fixtureResults,
  fixtures,
  organizerProfiles,
  playerProfiles,
  playoffs,
  stages,
  standingGroups,
  standings,
  users,
} from '../src/db/schema';
import { AdvancementService } from '../src/modules/competitions/advancement.service';
import { ResultsService } from '../src/modules/competitions/results.service';
import { Jobs } from '../src/modules/jobs/job-definitions';
import { JobsService } from '../src/modules/jobs/jobs.service';
import { Actor, API, enableMfa, MfaActor, nextTotp, player, verifiedUser } from './fixtures';
import { createHarness, Harness } from './harness';

/** P03-07: finalized results, the advance job and ledger, standings, playoffs, qualification. */
let h: Harness;
const DAY = 24 * 3_600_000;
const SLUG = 'adv-cup';
const REASON = 'Checked against the published rules';

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
  vi.restoreAllMocks();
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

type Fx = typeof fixtures.$inferSelect;
const results = () => h.app.get(ResultsService);
const advancement = () => h.app.get(AdvancementService);

async function drawn(count: number, rules: Record<string, unknown> = {}) {
  const org = await organizer();
  await seedingCompetition(org, count, rules);
  await publishSeeds(org);
  const res = await runDraw(org);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return org;
}
const live = async (): Promise<(Fx & { stageType: string; stageOrder: number })[]> =>
  (
    await h.db
      .select({ f: fixtures, type: stages.type, order: stages.order })
      .from(fixtures)
      .innerJoin(stages, eq(stages.id, fixtures.stageId))
      .where(isNull(fixtures.retiredAt))
      .orderBy(fixtures.round, fixtures.groupNo, fixtures.position)
  ).map((r) => ({ ...r.f, stageType: r.type, stageOrder: r.order }));
const byId = async (id: string) =>
  (await h.db.select().from(fixtures).where(eq(fixtures.id, id)))[0]!;

/** Finalizes as a confirmed result would (P05 calls the same interface). */
function fin(f: Fx, home: number, away: number, outcome?: 'home' | 'away' | 'draw') {
  return results().finalize({
    fixtureId: f.id,
    outcome: outcome ?? (home > away ? 'home' : home < away ? 'away' : 'draw'),
    homeScore: home,
    awayScore: away,
    source: 'mutual_confirmation',
    sourceRef: `confirmation-${f.key}`,
    finalizedBy: null,
  });
}
const ledger = () => h.db.select().from(advancementLedger);
const advanceJobs = async () =>
  (
    await h.db.execute<{ n: string }>(
      sql`SELECT count(*)::text AS n FROM pgboss.job WHERE name = 'competitions.advance'`,
    )
  ).rows[0]!.n;

describe('knockout advancement', () => {
  it('13 entries: byes give no result, winners fill slots once, unresolved fixtures hold only their branch', async () => {
    await drawn(13);
    let all = await live();
    const r1 = all.filter((f) => f.round === 1 && f.status === 'scheduled');
    const byes = all.filter((f) => f.status === 'bye');
    expect(r1).toHaveLength(5);
    expect(byes).toHaveLength(3);

    // Two first-round fixtures feeding the same slot pair, finalized at the same moment.
    const r2 = all.filter((f) => f.round === 2);
    const fedByTwo = r2.find(
      (f) =>
        'winner_of' in (f.homeSource as object) &&
        'winner_of' in (f.awaySource as object) &&
        r1.some((x) => x.id === (f.homeSource as { winner_of: string }).winner_of) &&
        r1.some((x) => x.id === (f.awaySource as { winner_of: string }).winner_of),
    )!;
    const a = r1.find((x) => x.id === (fedByTwo.homeSource as { winner_of: string }).winner_of)!;
    const b = r1.find((x) => x.id === (fedByTwo.awaySource as { winner_of: string }).winner_of)!;
    await Promise.all([fin(a, 2, 1), fin(b, 0, 3)]);
    // One fixture stays unresolved: the rest of the round goes on.
    const held = r1.find((x) => x.id !== a.id && x.id !== b.id)!;
    for (const f of r1.filter((x) => ![a.id, b.id, held.id].includes(x.id))) await fin(f, 1, 0);
    await h.drainJobs();

    const after = await byId(fedByTwo.id);
    expect(after.status).toBe('scheduled');
    expect([after.homeEntryId, after.awayEntryId]).toEqual([a.homeEntryId, b.awayEntryId]);
    // No result for any bye; the bye's entry was already in round 2.
    const resultRows = await h.db.select().from(fixtureResults);
    expect(
      resultRows.map((r) => r.fixtureId).filter((id) => byes.some((x) => x.id === id)),
    ).toEqual([]);
    expect(resultRows).toHaveLength(4);
    expect(await ledger()).toHaveLength(4);
    all = await live();
    const waiting = all.filter(
      (f) =>
        (f.homeSource as { winner_of?: string }).winner_of === held.id ||
        (f.awaySource as { winner_of?: string }).winner_of === held.id,
    );
    expect(waiting).toHaveLength(1);
    expect(waiting[0]!.status).toBe('awaiting_sources');
    expect(all.filter((f) => f.round === 2 && f.status === 'scheduled')).toHaveLength(3);

    // The independent branch goes on: a round-2 winner reaches round 3.
    const go = await byId(fedByTwo.id);
    await fin(go, 1, 2);
    await h.drainJobs();
    const r3 = (await live()).find(
      (f) =>
        (f.homeSource as { winner_of?: string }).winner_of === go.id ||
        (f.awaySource as { winner_of?: string }).winner_of === go.id,
    )!;
    expect([r3.homeEntryId, r3.awayEntryId]).toContain(go.awayEntryId);

    // Integrity: no draw in a knockout; byes, voids and waiting fixtures take no result.
    await expect(fin(held, 1, 1, 'draw')).rejects.toMatchObject({ status: 400 });
    await expect(fin(byes[0]!, 1, 0)).rejects.toMatchObject({ code: 'FIXTURE_NOT_PLAYABLE' });
    await expect(fin(waiting[0]!, 1, 0)).rejects.toMatchObject({ code: 'FIXTURE_NOT_PLAYABLE' });
    await expect(
      results().voidFixture({ fixtureId: held.id, reason: REASON, by: null }),
    ).rejects.toMatchObject({ code: 'FIXTURE_NOT_PLAYABLE' });
    // The competition is in play: a redraw is no longer possible.
    const org = (await h.db.select().from(competitions))[0]!;
    expect(org.status).toBe('in_progress');
  });

  it('duplicate finalization and duplicate job delivery apply once; a different result is refused', async () => {
    await drawn(4);
    const [f] = (await live()).filter((x) => x.round === 1);
    expect(await fin(f!, 2, 0)).toEqual({ revision: 1, alreadyFinal: false });
    expect(await fin(f!, 2, 0)).toEqual({ revision: 1, alreadyFinal: true });
    await expect(fin(f!, 3, 0)).rejects.toMatchObject({ code: 'RESULT_CONFLICT' });
    // The same job delivered twice more.
    const jobs = h.app.get(JobsService);
    await jobs.enqueue(Jobs.competitionAdvance, { fixtureId: f!.id, revision: 1 });
    await jobs.enqueue(Jobs.competitionAdvance, { fixtureId: f!.id, revision: 1 });
    await h.drainJobs();
    expect(await ledger()).toHaveLength(1);
    expect(await advancement().apply(f!.id, 1, 'manual')).toBe('duplicate');
    // Rows are insert-only.
    await expect(h.db.delete(fixtureResults)).rejects.toThrow();
    await expect(h.db.update(fixtureResults).set({ homeScore: 9 })).rejects.toThrow();
    await expect(h.db.delete(advancementLedger)).rejects.toThrow();
  });

  it('a rolled-back finalization leaves no result and no job', async () => {
    await drawn(4);
    const [f] = (await live()).filter((x) => x.round === 1);
    await expect(
      h.db.transaction(async (tx) => {
        await results().finalize(
          {
            fixtureId: f!.id,
            outcome: 'home',
            homeScore: 1,
            awayScore: 0,
            source: 'mutual_confirmation',
            sourceRef: 'c1',
            finalizedBy: null,
          },
          tx,
        );
        throw new Error('the caller failed after finalizing');
      }),
    ).rejects.toThrow('the caller failed');
    expect(await h.db.select().from(fixtureResults)).toHaveLength(0);
    expect((await byId(f!.id)).status).toBe('scheduled');
    expect(await advanceJobs()).toBe('0');
  });

  it('a worker crash is retried by the job system and applied exactly once', async () => {
    await drawn(4);
    const [f] = (await live()).filter((x) => x.round === 1);
    const adv = advancement() as unknown as { resolveDependents: () => Promise<unknown> };
    vi.spyOn(adv, 'resolveDependents').mockRejectedValueOnce(new Error('worker crashed'));
    await fin(f!, 1, 0);
    await h.drainJobs();
    expect(await ledger()).toHaveLength(0);
    const final = (await live()).find((x) => x.round === 2)!;
    expect([final.homeEntryId, final.awayEntryId]).toEqual([null, null]);
    // pg-boss scheduled the retry; let it be due now.
    await h.db.execute(
      sql`UPDATE pgboss.job SET start_after = now() WHERE name = 'competitions.advance' AND state = 'retry'`,
    );
    await h.drainJobs();
    expect(await ledger()).toHaveLength(1);
    const filled = await byId(final.id);
    expect([filled.homeEntryId, filled.awayEntryId].filter(Boolean)).toEqual([f!.homeEntryId]);
  });

  it('a fixture of a superseded draw takes no result', async () => {
    await drawn(4);
    const [f] = (await live()).filter((x) => x.round === 1);
    await h.db
      .update(fixtures)
      .set({ status: 'retired', retiredAt: h.clock.now(), retiredByRevision: 2 })
      .where(eq(fixtures.id, f!.id));
    await expect(fin(f!, 1, 0)).rejects.toMatchObject({ code: 'FIXTURE_NOT_PLAYABLE' });
  });
});

describe('league standings and playoffs', () => {
  /** e[0..n): entries in id order, as the engine sees them. */
  async function entryOrder() {
    return (
      await h.db.select({ id: entries.id }).from(entries).where(eq(entries.status, 'confirmed'))
    )
      .map((e) => e.id)
      .sort();
  }

  it('a tie for the title creates one decisive playoff even with two last results at once', async () => {
    await drawn(5, { format: { type: 'round_robin', legs: 1 } });
    const [A, B] = await entryOrder();
    const fx = (await live()).filter((f) => f.stageType === 'round_robin');
    const score = (f: Fx): [number, number] => {
      const has = (x: string) => f.homeEntryId === x || f.awayEntryId === x;
      if (has(A!) && has(B!)) return [1, 1];
      for (const x of [A!, B!]) if (has(x)) return f.homeEntryId === x ? [3, 0] : [0, 3];
      return [0, 0];
    };
    const [last1, last2, ...rest] = fx;
    for (const f of rest) await fin(f, ...score(f));
    await h.drainJobs();
    let [group] = await h.db.select().from(standingGroups);
    expect(group!.status).toBe('open');
    expect((await h.db.select().from(standings)).every((s) => s.provisional)).toBe(true);
    // Out of order: the two last results, applied in reverse, and their jobs delivered again.
    await Promise.all([fin(last1!, ...score(last1!)), fin(last2!, ...score(last2!))]);
    expect(await advancement().apply(last2!.id, 1, 'manual')).toBe('applied');
    expect(await advancement().apply(last1!.id, 1, 'manual')).toBe('applied');
    await h.drainJobs();
    expect(await ledger()).toHaveLength(10);
    const ps = await h.db.select().from(playoffs);
    expect(ps).toHaveLength(1);
    expect(ps[0]!.tiedEntries).toEqual([A, B].sort());
    expect(ps[0]!.randomness).toMatch(/^[0-9a-f]{64}$/);
    [group] = await h.db.select().from(standingGroups);
    expect(group!.status).toBe('complete');
    const decider = (await live()).filter((f) => f.stageType === 'playoff');
    expect(decider).toHaveLength(1);
    // The decider needs a winner.
    await expect(fin(decider[0]!, 2, 2, 'draw')).rejects.toMatchObject({ status: 400 });
    const winner = decider[0]!.awayEntryId!;
    await fin(decider[0]!, 2, 2, 'away'); // level after time, won on penalties
    await h.drainJobs();
    [group] = await h.db.select().from(standingGroups);
    expect(group!.status).toBe('locked');
    expect(group!.finalOrder![0]).toBe(winner);
    const table = await h.db.select().from(standings);
    expect(table.find((s) => s.entryId === winner)!.finalRank).toBe(1);
    expect(table.find((s) => s.entryId === [A, B].find((x) => x !== winner))!.finalRank).toBe(2);
    expect((await h.db.select().from(stages)).every((s) => s.status === 'completed')).toBe(true);
    // Public, with no Game ID.
    const pub = await get(`/competitions/${SLUG}/standings`);
    expect(pub.status).toBe(200);
    expect(pub.body.stages[0].groups[0].status).toBe('locked');
    expect(pub.body.stages[0].groups[0].playoffs[0].status).toBe('complete');
    expect(JSON.stringify(pub.body)).not.toMatch(/GID-/);
  });

  /** Plays the open playoff fixtures with `winner(home, away)` until the playoff is settled. */
  async function playOff(winner: (home: string, away: string) => string) {
    for (let round = 0; round < 10; round += 1) {
      const open = (await live()).filter(
        (f) => f.stageType === 'playoff' && f.status === 'scheduled',
      );
      if (!open.length) return;
      for (const f of open) {
        const w = winner(f.homeEntryId!, f.awayEntryId!);
        await fin(f, w === f.homeEntryId ? 1 : 0, w === f.homeEntryId ? 0 : 1);
      }
      await h.drainJobs();
    }
  }

  it('a four-way title tie keeps shared ranks inside the playoff placing (plan §6.3)', async () => {
    await drawn(4, { format: { type: 'round_robin', legs: 1 } });
    for (const f of (await live()).filter((x) => x.stageType === 'round_robin')) await fin(f, 0, 0);
    await h.drainJobs();
    const [p] = await h.db.select().from(playoffs);
    expect(p!.tiedEntries).toHaveLength(4);
    const [A, B, C, D] = p!.tiedEntries as [string, string, string, string];
    // D beats A, B and C; A beats B, B beats C, C beats A.
    const beats: Record<string, string[]> = { [D]: [A, B, C], [A]: [B], [B]: [C], [C]: [A] };
    await playOff((x, y) => (beats[x]?.includes(y) ? x : y));
    const [group] = await h.db.select().from(standingGroups);
    expect(group!.status).toBe('locked');
    const rank = Object.fromEntries(
      (await h.db.select().from(standings)).map((r) => [r.entryId, r.finalRank]),
    );
    expect([rank[D], rank[A], rank[B], rank[C]]).toEqual([1, 2, 2, 2]);
    const pub = (await get(`/competitions/${SLUG}/standings`)).body.stages[0].groups[0].rows;
    expect(
      Object.fromEntries(
        pub.map((r: { entryId: string; finalRank: number }) => [r.entryId, r.finalRank]),
      ),
    ).toEqual(rank);
  });

  it('a five-way title tie goes to the knockout fallback; the rest share one place', async () => {
    await drawn(5, { format: { type: 'round_robin', legs: 1 } });
    for (const f of (await live()).filter((x) => x.stageType === 'round_robin')) await fin(f, 1, 1);
    await h.drainJobs();
    const [p] = await h.db.select().from(playoffs);
    expect(p!.tiedEntries).toHaveLength(5);
    // The smaller id always wins its game.
    await playOff((x, y) => (x < y ? x : y));
    const [done] = await h.db.select().from(playoffs);
    expect(done!.status).toBe('complete');
    expect(
      (
        await h.db
          .select()
          .from(fixtures)
          .innerJoin(stages, eq(stages.id, fixtures.stageId))
          .where(eq(stages.type, 'playoff'))
      ).every((r) => r.fixtures.status === 'final'),
    ).toBe(true);
    const table = await h.db.select().from(standings);
    const ranks = table.map((r) => r.finalRank).sort();
    expect(ranks).toEqual([1, 2, 2, 2, 2]);
    expect(table.find((r) => r.finalRank === 1)!.entryId).toBe([...p!.tiedEntries].sort()[0]);
  });

  it('a cyclic three-way mini-league plays another round; the playoff stage stays open meanwhile', async () => {
    await drawn(8, {
      format: {
        type: 'groups_knockout',
        groupCount: 2,
        groupLegs: 1,
        qualifiersPerGroup: 2,
        groupDraw: 'snake',
      },
    });
    const all = await live();
    const g1 = all.filter((f) => f.stageType === 'groups' && f.groupNo === 1);
    const g2 = all.filter((f) => f.stageType === 'groups' && f.groupNo === 2);
    const ids = [...new Set(g1.flatMap((f) => [f.homeEntryId!, f.awayEntryId!]))].sort();
    const [A, B, C, D] = ids as [string, string, string, string];
    const g1Beats: Record<string, string[]> = { [A]: [B, D], [B]: [C, D], [C]: [A, D] };
    for (const f of g1) {
      const w = g1Beats[f.homeEntryId!]?.includes(f.awayEntryId!) ? f.homeEntryId : f.awayEntryId;
      await fin(f, w === f.homeEntryId ? 1 : 0, w === f.homeEntryId ? 0 : 1);
    }
    const decide = (f: Fx) => (f.homeEntryId! < f.awayEntryId! ? fin(f, 1, 0) : fin(f, 0, 1));
    const [lastB, ...restB] = g2;
    for (const f of restB) await decide(f);
    await h.drainJobs();
    const [p] = await h.db.select().from(playoffs);
    expect([...p!.tiedEntries].sort()).toEqual([A, B, C]);
    // First mini-league, cyclic again: A beats B, B beats C, C beats A.
    const round1 = (await live()).filter((f) => f.stageType === 'playoff');
    expect(round1).toHaveLength(3);
    for (const f of round1) {
      const w = g1Beats[f.homeEntryId!]?.includes(f.awayEntryId!) ? f.homeEntryId : f.awayEntryId;
      await fin(f, w === f.homeEntryId ? 1 : 0, w === f.homeEntryId ? 0 : 1);
    }
    // An unrelated job (group 2's last result) runs before the playoff's own jobs.
    await decide(lastB!);
    expect(await advancement().apply(lastB!.id, 1, 'unrelated-first')).toBe('applied');
    const playoffStage = async () =>
      (await h.db.select().from(stages).where(eq(stages.id, p!.playoffStageId)))[0]!;
    expect((await playoffStage()).status).toBe('in_progress');
    expect((await h.db.select().from(stages)).find((s) => s.type === 'groups')!.status).toBe(
      'in_progress',
    );
    await h.drainJobs();
    // Still tied after round one: a second mini-league is scheduled; the stage stays open.
    const round2 = (await live()).filter(
      (f) => f.stageType === 'playoff' && f.status === 'scheduled',
    );
    expect(round2).toHaveLength(3);
    expect((await playoffStage()).status).toBe('in_progress');
    const [g1Row] = (await h.db.select().from(standingGroups)).filter((g) => g.groupNo === 1);
    expect(g1Row!.status).toBe('complete');
    // Round two settles it: A wins both, B beats C.
    const r2Beats: Record<string, string[]> = { [A]: [B, C], [B]: [C] };
    await playOff((x, y) => (r2Beats[x]?.includes(y) ? x : y));
    expect((await playoffStage()).status).toBe('completed');
    const locked = (await h.db.select().from(standingGroups)).find((g) => g.groupNo === 1)!;
    expect(locked.status).toBe('locked');
    expect(locked.finalOrder!.slice(0, 2)).toEqual([A, B]);
    expect((await h.db.select().from(stages)).find((s) => s.type === 'groups')!.status).toBe(
      'completed',
    );
  });

  it('a void fixture completes its group with no points; corrections follow revisions; stale jobs do nothing', async () => {
    await drawn(3, { format: { type: 'round_robin', legs: 1 } });
    const [f1, f2, f3] = (await live()).filter((f) => f.stageType === 'round_robin');
    await fin(f1!, 2, 0);
    // Corrected before its job ran: revision 1 is stale, revision 2 applies.
    await expect(
      results().correct({
        fixtureId: f1!.id,
        outcome: 'away',
        homeScore: 0,
        awayScore: 1,
        source: 'official_ruling',
        sourceRef: 'ruling-1',
        finalizedBy: null,
        expectedRevision: 2,
        reason: REASON,
      }),
    ).rejects.toMatchObject({ code: 'COMPETITION_STALE' });
    expect(
      await results().correct({
        fixtureId: f1!.id,
        outcome: 'away',
        homeScore: 0,
        awayScore: 1,
        source: 'official_ruling',
        sourceRef: 'ruling-1',
        finalizedBy: null,
        expectedRevision: 1,
        reason: REASON,
      }),
    ).toEqual({ revision: 2 });
    await h.drainJobs();
    expect((await ledger()).map((l) => l.resultRevision)).toEqual([2]);
    expect(await advancement().apply(f1!.id, 1, 'late-delivery')).toBe('stale');
    const winnerRow = (await h.db.select().from(standings)).find(
      (s) => s.entryId === f1!.awayEntryId,
    )!;
    expect(winnerRow.points).toBe(3);

    await results().voidFixture({ fixtureId: f2!.id, reason: 'Both sides absent', by: null });
    await fin(f3!, 0, 0);
    await h.drainJobs();
    const [group] = await h.db.select().from(standingGroups);
    expect(group!.status).toBe('locked');
    const table = await h.db.select().from(standings);
    expect(table.reduce((t, s) => t + s.played, 0)).toBe(4); // two played fixtures, the void none
    expect((await byId(f2!.id)).status).toBe('void');
    expect(
      (await h.db.select().from(fixtureResults)).filter((r) => r.fixtureId === f2!.id),
    ).toHaveLength(0);
    // Locked: no more corrections.
    await expect(
      results().correct({
        fixtureId: f3!.id,
        outcome: 'home',
        homeScore: 1,
        awayScore: 0,
        source: 'official_ruling',
        sourceRef: 'ruling-2',
        finalizedBy: null,
        expectedRevision: 1,
        reason: REASON,
      }),
    ).rejects.toMatchObject({ code: 'GROUP_LOCKED' });
  });
});

describe('groups then knockout', () => {
  it('a locked group fills its crossover slots; an unresolved group holds only its own', async () => {
    await drawn(8, {
      format: {
        type: 'groups_knockout',
        groupCount: 2,
        groupLegs: 1,
        qualifiersPerGroup: 2,
        groupDraw: 'snake',
      },
    });
    const all = await live();
    const group = (g: number) => all.filter((f) => f.stageType === 'groups' && f.groupNo === g);
    // In each group the entry with the smaller id wins 1-0: no ties.
    const decide = (f: Fx) => (f.homeEntryId! < f.awayEntryId! ? fin(f, 1, 0) : fin(f, 0, 1));
    for (const f of group(1)) await decide(f);
    const [heldB, ...restB] = group(2);
    for (const f of restB) await decide(f);
    await h.drainJobs();
    const groups = await h.db.select().from(standingGroups);
    const g1 = groups.find((g) => g.groupNo === 1)!;
    expect(g1.status).toBe('locked');
    expect(groups.find((g) => g.groupNo === 2)!.status).toBe('open');
    const ko = (await live()).filter((f) => f.stageType === 'knockout' && f.round === 4);
    // A1 v B2 and B1 v A2: the A sides are known, the B sides wait.
    expect(ko[0]!.homeEntryId).toBe(g1.finalOrder![0]);
    expect(ko[0]!.awayEntryId).toBeNull();
    expect(ko[1]!.awayEntryId).toBe(g1.finalOrder![1]);
    expect(ko[1]!.homeEntryId).toBeNull();
    expect(ko.every((f) => f.status === 'awaiting_sources')).toBe(true);
    const gb = await h.db.select().from(standings).where(eq(standings.groupNo, 2));
    expect(gb.every((s) => s.provisional)).toBe(true);
    await decide(heldB!);
    await h.drainJobs();
    const ready = (await live()).filter((f) => f.stageType === 'knockout' && f.round === 4);
    expect(ready.every((f) => f.status === 'scheduled')).toBe(true);
    const g2 = (await h.db.select().from(standingGroups)).find((g) => g.groupNo === 2)!;
    expect(ready[0]!.awayEntryId).toBe(g2.finalOrder![1]);
    expect(ready[1]!.homeEntryId).toBe(g2.finalOrder![0]);
    expect((await h.db.select().from(stages)).find((s) => s.type === 'groups')!.status).toBe(
      'completed',
    );
  });
});

describe('clan standings', () => {
  it('rank by individual games, never by football goals', async () => {
    const org = await organizer();
    const now = h.clock.now().getTime();
    const created = await post(org, '/competitions', {
      name: 'Clan League',
      slug: SLUG,
      entryType: 'clan',
      visibility: 'public',
      timezone: 'Africa/Cairo',
      registrationOpensAt: new Date(now + DAY).toISOString(),
      registrationClosesAt: new Date(now + 5 * DAY).toISOString(),
      rules: baseRules({
        format: { type: 'round_robin', legs: 1 },
        gamesPerEncounter: 3,
        roster: { min: 3, max: 4, lock: 'registration_close', lateAdditions: 0 },
      }),
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const pub = await post(org, `/competitions/${SLUG}/publish`, { version: 1 });
    h.clock.advance(DAY);
    await post(org, `/competitions/${SLUG}/open-registration`, { version: pub.body.version });
    const entryOf: Record<string, string> = {};
    for (const tag of ['XXX', 'YYY', 'ZZZ']) {
      const names = [
        `${tag.toLowerCase()}_lead`,
        ...[1, 2, 3].map((i) => `${tag.toLowerCase()}_p${i}`),
      ];
      for (const u of names) await person(u);
      const [row] = await h.db
        .insert(clans)
        .values({
          name: `${tag} Clan`,
          tag,
          description: 'A clan',
          contactUrl: 'https://example.com/c',
        })
        .returning({ id: clans.id });
      for (const [i, u] of names.entries()) {
        const [p] = await h.db
          .select({ id: playerProfiles.id })
          .from(playerProfiles)
          .innerJoin(users, eq(users.id, playerProfiles.userId))
          .where(eq(users.username, u));
        await h.db
          .insert(clanMemberships)
          .values({ clanId: row!.id, playerId: p!.id, role: i === 0 ? 'leader' : 'member' });
      }
      const reg = await post(actors.get(names[0]!)!, `/competitions/${SLUG}/clan-entries`, {
        clanTag: tag,
        roster: names.slice(1),
      });
      expect(reg.status, JSON.stringify(reg.body)).toBe(201);
      entryOf[tag] = reg.body.id;
    }
    h.clock.advance(4 * DAY);
    await post(org, `/competitions/${SLUG}/close-registration`, { version: await version(org) });
    await post(org, `/competitions/${SLUG}/start-seeding`, { version: await version(org) });
    await publishSeeds(org);
    expect((await runDraw(org)).status).toBe(200);
    // X beats Y 3-0 in games (football goals 3-10); Y beats Z 2-1 (1-8); Z beats X 2-1 (9-2).
    const plan: Record<string, [string, number, string, number, number, number]> = {};
    plan['XXX|YYY'] = ['XXX', 3, 'YYY', 0, 3, 10];
    plan['YYY|ZZZ'] = ['YYY', 2, 'ZZZ', 1, 1, 8];
    plan['XXX|ZZZ'] = ['ZZZ', 2, 'XXX', 1, 9, 2];
    const tagOf = (id: string) => Object.keys(entryOf).find((t) => entryOf[t] === id)!;
    for (const f of await live()) {
      const pair = [tagOf(f.homeEntryId!), tagOf(f.awayEntryId!)].sort().join('|');
      const [winTag, wg, , lg, wGoals, lGoals] = plan[pair]!;
      const homeWins = tagOf(f.homeEntryId!) === winTag;
      await results().finalize({
        fixtureId: f.id,
        outcome: homeWins ? 'home' : 'away',
        homeScore: homeWins ? wg : lg,
        awayScore: homeWins ? lg : wg,
        homeGameGoals: homeWins ? wGoals : lGoals,
        awayGameGoals: homeWins ? lGoals : wGoals,
        source: 'encounter_aggregate',
        sourceRef: `encounter-${f.key}`,
        finalizedBy: null,
      });
    }
    await h.drainJobs();
    const table = (await h.db.select().from(standings)).sort((a, b) => a.position - b.position);
    expect(table.map((r) => tagOf(r.entryId))).toEqual(['XXX', 'ZZZ', 'YYY']);
    expect(table.map((r) => r.difference)).toEqual([2, 0, -2]);
    expect(table.every((r) => r.points === 3)).toBe(true);
  });
});
