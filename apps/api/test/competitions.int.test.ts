import { ORGANIZER_POLICY_VERSION, RANKING_RULESET } from '@efp/contracts';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLogs, competitions, organizerProfiles, users } from '../src/db/schema';
import {
  Actor,
  admin,
  API,
  enableMfa,
  MfaActor,
  nextTotp,
  owner,
  player,
  verifiedUser,
} from './fixtures';
import { createHarness, Harness } from './harness';

let h: Harness;
const DAY = 24 * 3_600_000;
const REASON = 'Needed for the pilot season schedule';

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

type Tier = 'community' | 'verified' | 'official';

/** A user with MFA who accepted the Organizer Integrity Policy (Community), optionally raised to a tier. */
async function organizer(
  username: string,
  tier: Tier = 'community',
  withProfile = false,
): Promise<MfaActor> {
  const base: Actor = withProfile ? await player(h, username) : await verifiedUser(h, username);
  const actor = await enableMfa(h, base);
  const res = await h.http
    .post(`${API}/me/organizer/policy`)
    .set('Cookie', actor.cookie)
    .send({ version: ORGANIZER_POLICY_VERSION });
  expect(res.status, JSON.stringify(res.body)).toBe(204);
  if (tier !== 'community') {
    // Setup only: the tier flows have their own tests (organizers.int.test.ts).
    const [u] = await h.db.select({ id: users.id }).from(users).where(eq(users.username, username));
    await h.db
      .update(organizerProfiles)
      .set({ tier, verifiedAt: h.clock.now() })
      .where(eq(organizerProfiles.userId, u!.id));
  }
  return actor;
}

const rules = (over: Record<string, unknown> = {}) => ({
  format: { type: 'single_elimination' },
  capacity: 16,
  gamesPerEncounter: 1,
  seedingMethod: 'random_draw',
  deadlines: { resultSubmissionHours: 24, noShowMinutes: 15, postponement: 'not_allowed' },
  evidencePolicy: 'screenshot',
  description: 'Weekly cup',
  ...over,
});

const clanRules = (over: Record<string, unknown> = {}) =>
  rules({
    gamesPerEncounter: 5,
    roster: { min: 5, max: 8, lock: 'registration_close', lateAdditions: 0 },
    ...over,
  });

function competition(over: Record<string, unknown> = {}) {
  const now = h.clock.now().getTime();
  return {
    name: 'Nile Winter Cup',
    slug: 'nile-winter-cup',
    entryType: 'individual',
    visibility: 'unlisted',
    timezone: 'Africa/Cairo',
    registrationOpensAt: new Date(now + 2 * DAY).toISOString(),
    registrationClosesAt: new Date(now + 5 * DAY).toISOString(),
    rules: rules(),
    ...over,
  };
}

const post = (a: Actor, path: string, body: unknown = {}) =>
  h.http
    .post(`${API}${path}`)
    .set('Cookie', a.cookie)
    .send(body as object);
const get = (path: string, a?: Actor) => {
  const r = h.http.get(`${API}${path}`);
  return a ? r.set('Cookie', a.cookie) : r;
};

async function create(a: Actor, over: Record<string, unknown> = {}) {
  const res = await post(a, '/competitions', competition(over));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
}

async function stepUp(a: MfaActor) {
  const res = await post(a, '/auth/step-up', { code: nextTotp(h, a.secret) });
  expect(res.status).toBe(204);
}

async function rejectsWith(p: Promise<unknown>, re: RegExp): Promise<void> {
  const err = await p.then(
    () => null,
    (e: unknown) => e as { message: string; cause?: { message: string } },
  );
  expect(err, 'expected the statement to fail').not.toBeNull();
  expect(`${err!.message} ${err!.cause?.message ?? ''}`).toMatch(re);
}

const actions = async (targetId: string) =>
  (
    await h.db
      .select({ action: auditLogs.action })
      .from(auditLogs)
      .where(and(eq(auditLogs.targetType, 'competition'), eq(auditLogs.targetId, targetId)))
  ).map((r) => r.action);

describe('create and publish', () => {
  it('a Community organizer creates a draft, publishes it, and the public sees it only then', async () => {
    const org = await organizer('org_one');
    const c = await create(org);
    expect(c).toMatchObject({
      status: 'draft',
      version: 1,
      capacity: 16,
      capacityReview: 'not_needed',
      organizer: { username: 'org_one', tier: 'community' },
      rules: { versionNo: 1 },
      projection: { rounds: 4, fixtures: 15, games: 15 },
      canManage: true,
    });
    expect(c.rules.rules.ranking).toBe(RANKING_RULESET);
    expect(c.rules.rules.points).toEqual({ win: 3, draw: 1, loss: 0 });
    expect((await get('/competitions/nile-winter-cup')).status).toBe(404);

    const pub = await post(org, '/competitions/nile-winter-cup/publish', { version: 1 });
    expect(pub.status, JSON.stringify(pub.body)).toBe(200);
    expect(pub.body).toMatchObject({ status: 'published', version: 2 });
    const page = await get('/competitions/nile-winter-cup');
    expect(page.status).toBe(200);
    expect(page.body).not.toHaveProperty('capacityReview');
    // Unlisted: reachable by address, never in the public list.
    expect((await get('/competitions')).body.items).toEqual([]);
    expect(await actions(c.id)).toEqual(['competition.created', 'competition.published']);
    expect(
      (await get('/me/competitions', org)).body.items.map((i: { slug: string }) => i.slug),
    ).toEqual(['nile-winter-cup']);
  });

  it('a Verified organizer can list publicly and run a 256-player knockout', async () => {
    const org = await organizer('org_ver', 'verified');
    await create(org, { visibility: 'public', rules: rules({ capacity: 256 }) });
    expect((await post(org, '/competitions/nile-winter-cup/publish', { version: 1 })).status).toBe(
      200,
    );
    expect((await get('/competitions')).body.items).toHaveLength(1);
  });

  it('refuses people who are not active organizers with two-step verification', async () => {
    const plain = await verifiedUser(h, 'not_org');
    expect((await post(plain, '/competitions', competition())).body.code).toBe(
      'MFA_ENROLLMENT_REQUIRED',
    );
    const withMfa = await enableMfa(h, await verifiedUser(h, 'mfa_only'));
    expect((await post(withMfa, '/competitions', competition())).body.code).toBe(
      'ORGANIZER_REQUIRED',
    );
    const org = await organizer('org_susp');
    await h.db.update(organizerProfiles).set({ status: 'suspended' });
    expect((await post(org, '/competitions', competition())).body.code).toBe('ORGANIZER_REQUIRED');
  });
});

describe('tiers, caps and O-122', () => {
  it('Community: unlisted only, not rated, not Official, and within the approved caps', async () => {
    const org = await organizer('org_c');
    for (const over of [{ visibility: 'public' }, { isRated: true }, { isOfficial: true }]) {
      const res = await post(org, '/competitions', competition(over));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('ORGANIZER_REQUIRED');
    }
    const big = await post(org, '/competitions', competition({ rules: rules({ capacity: 65 }) }));
    expect(big.status).toBe(422);
    expect(big.body.code).toBe('COMPETITION_INVALID');
    expect(big.body.errors['rules.capacity'][0]).toMatch(/allows 64/);
    const clans = await post(
      org,
      '/competitions',
      competition({ entryType: 'clan', rules: clanRules({ capacity: 17 }) }),
    );
    expect(clans.body.errors['rules.capacity'][0]).toMatch(/allows 16 clans/);
    const league = await post(
      org,
      '/competitions',
      competition({ rules: rules({ format: { type: 'round_robin', legs: 1 }, capacity: 17 }) }),
    );
    expect(league.status).toBe(422);
    expect(
      (await post(org, '/competitions', competition({ rules: rules({ capacity: 64 }) }))).status,
    ).toBe(201);
  });

  it('a group holds at most 8 entries, even for an Official organizer', async () => {
    const org = await organizer('org_g', 'verified');
    const res = await post(
      org,
      '/competitions',
      competition({
        rules: rules({
          capacity: 36,
          format: {
            type: 'groups_knockout',
            groupCount: 4,
            groupLegs: 1,
            qualifiersPerGroup: 2,
            groupDraw: 'snake',
          },
        }),
      }),
    );
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.errors)).toContain('rules.format.groupCount');
  });

  it('a default crossover that pairs one group in the first round is refused; a published order is accepted', async () => {
    const org = await organizer('org_x', 'verified');
    const groups = {
      type: 'groups_knockout',
      groupCount: 3,
      groupLegs: 1,
      qualifiersPerGroup: 2,
      groupDraw: 'snake',
    };
    const bad = await post(
      org,
      '/competitions',
      competition({ rules: rules({ capacity: 12, format: groups }) }),
    );
    expect(bad.status).toBe(422);
    expect(Object.keys(bad.body.errors)).toContain('rules.format.crossoverSeedOrder');
    const order = [
      { group: 1, rank: 1 },
      { group: 2, rank: 1 },
      { group: 3, rank: 1 },
      { group: 2, rank: 2 },
      { group: 3, rank: 2 },
      { group: 1, rank: 2 },
    ];
    expect(
      (
        await post(
          org,
          '/competitions',
          competition({
            rules: rules({ capacity: 12, format: { ...groups, crossoverSeedOrder: order } }),
          }),
        )
      ).status,
    ).toBe(201);
  });

  it('O-122: rated and Official competitions always require a verified Game ID', async () => {
    const ver = await organizer('org_rated', 'verified');
    const rated = await create(ver, { isRated: true, requiresVerifiedGameId: false });
    expect(rated.requiresVerifiedGameId).toBe(true);
    const off = await organizer('org_off', 'official');
    const official = await create(off, { slug: 'official-cup', isOfficial: true });
    expect(official.requiresVerifiedGameId).toBe(true);
    await rejectsWith(
      h.db.execute(
        sql`UPDATE competitions SET requires_verified_game_id = false WHERE slug = 'official-cup'`,
      ),
      /ck_competition_o122/,
    );
  });

  it('an Official event needs the owner’s capacity review before publishing; a size change needs it again', async () => {
    const off = await organizer('org_o', 'official');
    const c = await create(off, { isOfficial: true, rules: rules({ capacity: 512 }) });
    expect(c.capacityReview).toBe('pending');
    const blocked = await post(off, '/competitions/nile-winter-cup/publish', { version: 1 });
    expect(blocked.body.code).toBe('CAPACITY_REVIEW_REQUIRED');

    const adm = await admin(h);
    await stepUp(adm);
    expect(
      (
        await post(adm, '/admin/competitions/nile-winter-cup/capacity-review/approve', {
          ruleVersionNo: 1,
          reason: REASON,
        })
      ).status,
    ).toBe(403);
    const own = await owner(h);
    h.clock.advance(11 * 60_000);
    expect(
      (
        await post(own, '/admin/competitions/nile-winter-cup/capacity-review/approve', {
          ruleVersionNo: 1,
          reason: REASON,
        })
      ).body.code,
    ).toBe('STEP_UP_REQUIRED');
    await stepUp(own);
    const ok = await post(own, '/admin/competitions/nile-winter-cup/capacity-review/approve', {
      ruleVersionNo: 1,
      reason: REASON,
    });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.capacityReview).toBe('approved');

    const changed = await post(off, '/competitions/nile-winter-cup/rules', {
      baseVersionNo: 1,
      rules: rules({ capacity: 600 }),
      changelog: 'Bigger field',
    });
    expect(changed.status).toBe(201);
    expect(changed.body.capacityReview).toBe('pending');
    expect(
      (await post(off, '/competitions/nile-winter-cup/publish', { version: changed.body.version }))
        .body.code,
    ).toBe('CAPACITY_REVIEW_REQUIRED');
    await stepUp(own);
    await post(own, '/admin/competitions/nile-winter-cup/capacity-review/approve', {
      ruleVersionNo: 2,
      reason: REASON,
    });
    const v = (await get('/competitions/nile-winter-cup/manage', off)).body.version;
    expect((await post(off, '/competitions/nile-winter-cup/publish', { version: v })).status).toBe(
      200,
    );
    expect(await actions(c.id)).toContain('competition.capacity_approved');
  });

  it('regression: a change of games per encounter voids an Official capacity approval (75 → 135 games)', async () => {
    const off = await organizer('org_w', 'official');
    const clans = (games: number, over: Record<string, unknown> = {}) =>
      clanRules({
        gamesPerEncounter: games,
        roster: { min: 9, max: 12, lock: 'registration_close', lateAdditions: 0 },
        ...over,
      });
    const c = await create(off, { isOfficial: true, entryType: 'clan', rules: clans(5) });
    expect(c.projection.games).toBe(75);
    const own = await owner(h);
    await stepUp(own);
    const approved = await post(
      own,
      '/admin/competitions/nile-winter-cup/capacity-review/approve',
      { ruleVersionNo: 1, reason: REASON },
    );
    expect(approved.body.capacityReview).toBe('approved');

    // A text-only change keeps the approval.
    const text = await post(off, '/competitions/nile-winter-cup/rules', {
      baseVersionNo: 1,
      rules: clans(5, { description: 'Now with a trophy' }),
      changelog: 'Description',
    });
    expect(text.body.capacityReview).toBe('approved');

    // Nine games per encounter: same 16 clans, 135 games. The approval no longer holds.
    const heavier = await post(off, '/competitions/nile-winter-cup/rules', {
      baseVersionNo: 2,
      rules: clans(9),
      changelog: 'Best of nine',
    });
    expect(heavier.status, JSON.stringify(heavier.body)).toBe(201);
    expect(heavier.body.projection.games).toBe(135);
    expect(heavier.body.capacityReview).toBe('pending');
    expect(
      (await post(off, '/competitions/nile-winter-cup/publish', { version: heavier.body.version }))
        .body.code,
    ).toBe('CAPACITY_REVIEW_REQUIRED');

    // Legs and format changes count too.
    const league = await post(off, '/competitions/nile-winter-cup/rules', {
      baseVersionNo: 3,
      rules: clans(9, { format: { type: 'round_robin', legs: 1 } }),
      changelog: 'League',
    });
    expect(league.body.capacityReview).toBe('pending');
    expect(await actions(c.id)).toEqual(expect.arrayContaining(['competition.capacity_approved']));
  });

  it('regression: an approval must name the reviewed rule version; a stale or tampered approval is refused', async () => {
    const off = await organizer('org_st2', 'official');
    await create(off, { isOfficial: true, rules: rules({ capacity: 300 }) });
    await post(off, '/competitions/nile-winter-cup/rules', {
      baseVersionNo: 1,
      rules: rules({ capacity: 400 }),
      changelog: 'Bigger field',
    });
    const own = await owner(h);
    await stepUp(own);
    const stale = await post(own, '/admin/competitions/nile-winter-cup/capacity-review/approve', {
      ruleVersionNo: 1,
      reason: REASON,
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('COMPETITION_STALE');
    const ok = await post(own, '/admin/competitions/nile-winter-cup/capacity-review/approve', {
      ruleVersionNo: 2,
      reason: REASON,
    });
    expect(ok.body.capacityReview).toBe('approved');

    // Even if the stored approval were tampered with, publishing checks the approved workload.
    await h.db.execute(sql`UPDATE competitions SET capacity_reviewed_workload = ${'0'.repeat(64)}`);
    const res = await post(off, '/competitions/nile-winter-cup/publish', {
      version: ok.body.version,
    });
    expect(res.body.code, `${res.status} ${JSON.stringify(res.body).slice(0, 300)}`).toBe(
      'CAPACITY_REVIEW_REQUIRED',
    );
    // An approval without its binding cannot be stored at all.
    await rejectsWith(
      h.db.execute(sql`UPDATE competitions SET capacity_reviewed_version_no = NULL`),
      /ck_competition_capacity_approval/,
    );
  });

  it('publishing re-checks the organizer’s current tier', async () => {
    const org = await organizer('org_down', 'verified');
    await create(org, { visibility: 'public', rules: rules({ capacity: 128 }) });
    await h.db.update(organizerProfiles).set({ tier: 'community', verifiedAt: null });
    const res = await post(org, '/competitions/nile-winter-cup/publish', { version: 1 });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ORGANIZER_REQUIRED');
  });
});

describe('lifecycle, versions and schedule', () => {
  it('stale versions, repeated publishing, past dates and cancelled competitions are refused', async () => {
    const org = await organizer('org_l');
    await create(org);
    expect(
      (await post(org, '/competitions/nile-winter-cup/publish', { version: 7 })).body.code,
    ).toBe('COMPETITION_STALE');
    h.clock.advance(3 * DAY);
    const past = await post(org, '/competitions/nile-winter-cup/publish', { version: 1 });
    expect(past.status).toBe(422);
    expect(past.body.errors.registrationOpensAt).toBeDefined();
    const now = h.clock.now().getTime();
    const upd = await h.http
      .patch(`${API}/competitions/nile-winter-cup`)
      .set('Cookie', org.cookie)
      .send({
        version: 1,
        registrationOpensAt: new Date(now + DAY).toISOString(),
        registrationClosesAt: new Date(now + 3 * DAY).toISOString(),
      });
    expect(upd.status, JSON.stringify(upd.body)).toBe(200);
    expect((await post(org, '/competitions/nile-winter-cup/publish', { version: 2 })).status).toBe(
      200,
    );
    expect(
      (await post(org, '/competitions/nile-winter-cup/publish', { version: 3 })).body.code,
    ).toBe('COMPETITION_STATE');
    const cancelled = await post(org, '/competitions/nile-winter-cup/cancel', {
      version: 3,
      reason: REASON,
    });
    expect(cancelled.body).toMatchObject({ status: 'cancelled', cancelReason: REASON });
    expect(
      (await post(org, '/competitions/nile-winter-cup/publish', { version: 4 })).body.code,
    ).toBe('COMPETITION_STATE');
    await rejectsWith(
      h.db.execute(sql`UPDATE competitions SET status = 'published', cancel_reason = NULL`),
      /cancelled competition/,
    );
  });

  it('two concurrent publishes: exactly one succeeds', async () => {
    const org = await organizer('org_race');
    await create(org);
    const results = await Promise.all(
      [1, 2, 3].map(() => post(org, '/competitions/nile-winter-cup/publish', { version: 1 })),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
  });

  it('schedule and roster rules are checked against each other', async () => {
    const org = await organizer('org_s');
    const now = h.clock.now().getTime();
    const backwards = await post(
      org,
      '/competitions',
      competition({
        registrationClosesAt: new Date(now + DAY).toISOString(),
        registrationOpensAt: new Date(now + 2 * DAY).toISOString(),
      }),
    );
    expect(backwards.body.errors.registrationClosesAt).toBeDefined();
    const indivRoster = await post(org, '/competitions', competition({ rules: clanRules() }));
    expect(indivRoster.body.errors['rules.roster']).toBeDefined();
    const noRoster = await post(
      org,
      '/competitions',
      competition({ entryType: 'clan', rules: rules({ gamesPerEncounter: 5 }) }),
    );
    expect(noRoster.body.errors['rules.roster']).toBeDefined();
    const small = await post(
      org,
      '/competitions',
      competition({
        entryType: 'clan',
        rules: clanRules({
          roster: { min: 3, max: 8, lock: 'registration_close', lateAdditions: 0 },
        }),
      }),
    );
    expect(small.body.errors['rules.roster.min']).toBeDefined();
    const scheduled = clanRules({
      roster: { min: 5, max: 8, lock: 'scheduled', lateAdditions: 1 },
    });
    expect(
      (await post(org, '/competitions', competition({ entryType: 'clan', rules: scheduled }))).body
        .errors.rosterLockAt,
    ).toBeDefined();
    const ok = await post(
      org,
      '/competitions',
      competition({
        entryType: 'clan',
        rules: scheduled,
        rosterLockAt: new Date(now + 6 * DAY).toISOString(),
      }),
    );
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    expect(ok.body.projection.games).toBe(15 * 5);
    expect(
      (await post(org, '/competitions', competition({ slug: 'nile-winter-cup' }))).body.code,
    ).toBe('COMPETITION_SLUG_TAKEN');
  });

  it('rule versions: stale base refused, critical and non-critical changes marked', async () => {
    const org = await organizer('org_v');
    await create(org);
    expect(
      (
        await post(org, '/competitions/nile-winter-cup/rules', {
          baseVersionNo: 2,
          rules: rules(),
          changelog: 'x y z',
        })
      ).body.code,
    ).toBe('COMPETITION_STALE');
    const text = await post(org, '/competitions/nile-winter-cup/rules', {
      baseVersionNo: 1,
      rules: rules({ description: 'Now with prizes' }),
      changelog: 'Description',
    });
    expect(text.status).toBe(201);
    const size = await post(org, '/competitions/nile-winter-cup/rules', {
      baseVersionNo: 2,
      rules: rules({ capacity: 32 }),
      changelog: 'More places',
    });
    expect(size.body.capacity).toBe(32);
    expect(
      size.body.ruleHistory.map((v: { versionNo: number; critical: boolean }) => [
        v.versionNo,
        v.critical,
      ]),
    ).toEqual([
      [1, true],
      [2, false],
      [3, true],
    ]);
  });

  it('after the freeze, critical changes need an approved exception (service and database)', async () => {
    const org = await organizer('org_f');
    const c = await create(org);
    // Setup only: registration_open is reached in P03-04; the freeze is what matters here.
    await h.db.execute(
      sql`UPDATE competitions SET status = 'registration_open', published_at = now(), rules_frozen_at = now() WHERE id = ${c.id}`,
    );
    const critical = await post(org, '/competitions/nile-winter-cup/rules', {
      baseVersionNo: 1,
      rules: rules({ capacity: 32 }),
      changelog: 'More places',
    });
    expect(critical.status).toBe(409);
    expect(critical.body.code).toBe('RULES_FROZEN');
    const text = await post(org, '/competitions/nile-winter-cup/rules', {
      baseVersionNo: 1,
      rules: rules({ prizeText: 'Trophy' }),
      changelog: 'Prize text',
    });
    expect(text.status, JSON.stringify(text.body)).toBe(201);
    // The database refuses the same critical change written directly, without an exception.
    await rejectsWith(
      h.db.execute(
        sql`INSERT INTO competition_rule_versions (competition_id, version_no, rules, critical_hash, changelog) VALUES (${c.id}, 3, '{}', ${'a'.repeat(64)}, 'direct')`,
      ),
      /approved rule exception/,
    );
    await rejectsWith(
      h.db.execute(sql`UPDATE competition_rule_versions SET changelog = 'edited'`),
      /insert-only/,
    );
    await rejectsWith(h.db.execute(sql`DELETE FROM competition_rule_versions`), /insert-only/);
    await rejectsWith(
      h.db.execute(
        sql`INSERT INTO competition_rule_versions (competition_id, version_no, rules, critical_hash, changelog) VALUES (${c.id}, 9, '{}', ${'a'.repeat(64)}, 'gap')`,
      ),
      /does not follow/,
    );
    await rejectsWith(
      h.db.execute(sql`UPDATE competitions SET rules_frozen_at = NULL WHERE id = ${c.id}`),
      /frozen rules|ck_competition_frozen/,
    );
    await rejectsWith(
      h.db.execute(sql`UPDATE competitions SET slug = 'other' WHERE id = ${c.id}`),
      /immutable/,
    );
  });
});

describe('competition staff and who may act', () => {
  it('organizer appoints staff; moderators run but do not appoint moderators or cancel; referees only view', async () => {
    const org = await organizer('org_st');
    const cm = await enableMfa(h, await verifiedUser(h, 'comp_mod'));
    const ref = await enableMfa(h, await verifiedUser(h, 'the_ref'));
    const other = await enableMfa(h, await verifiedUser(h, 'outsider'));
    const c = await create(org);

    const appointRef = await post(org, '/competitions/nile-winter-cup/staff', {
      username: 'the_ref',
      role: 'referee',
      canDecideDisputes: true,
      reason: REASON,
    });
    expect(appointRef.status, JSON.stringify(appointRef.body)).toBe(201);
    expect(
      (
        await post(org, '/competitions/nile-winter-cup/staff', {
          username: 'comp_mod',
          role: 'competition_moderator',
          reason: REASON,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await post(org, '/competitions/nile-winter-cup/staff', {
          username: 'the_ref',
          role: 'referee',
          reason: REASON,
        })
      ).body.code,
    ).toBe('COMPETITION_STAFF_CONFLICT');
    expect(
      (
        await post(org, '/competitions/nile-winter-cup/staff', {
          username: 'org_st',
          role: 'referee',
          reason: REASON,
        })
      ).body.code,
    ).toBe('COMPETITION_STAFF_CONFLICT');
    expect(
      (
        await post(org, '/competitions/nile-winter-cup/staff', {
          username: 'outsider',
          role: 'competition_moderator',
          canDecideDisputes: true,
          reason: REASON,
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await post(cm, '/competitions/nile-winter-cup/staff', {
          username: 'outsider',
          role: 'competition_moderator',
          reason: REASON,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await post(cm, '/competitions/nile-winter-cup/staff', {
          username: 'outsider',
          role: 'referee',
          reason: REASON,
        })
      ).status,
    ).toBe(201);
    expect(
      (await post(cm, '/competitions/nile-winter-cup/cancel', { version: 1, reason: REASON }))
        .status,
    ).toBe(403);

    const view = await get('/competitions/nile-winter-cup/manage', ref);
    expect(view.status).toBe(200);
    expect(view.body.canManage).toBe(false);
    expect((await post(ref, '/competitions/nile-winter-cup/publish', { version: 1 })).status).toBe(
      403,
    );
    expect((await post(cm, '/competitions/nile-winter-cup/publish', { version: 1 })).status).toBe(
      200,
    );

    const staff = (await get('/competitions/nile-winter-cup/manage', org)).body.staff;
    expect(
      staff.map((s: { username: string; role: string }) => `${s.username}:${s.role}`).sort(),
    ).toEqual(['comp_mod:competition_moderator', 'outsider:referee', 'the_ref:referee']);
    const refRow = staff.find((s: { username: string }) => s.username === 'the_ref');
    expect(
      (
        await post(cm, `/competitions/nile-winter-cup/staff/${refRow.id}/revoke`, {
          reason: REASON,
        })
      ).status,
    ).toBe(200);
    const cmRow = staff.find((s: { username: string }) => s.username === 'comp_mod');
    expect(
      (await post(cm, `/competitions/nile-winter-cup/staff/${cmRow.id}/revoke`, { reason: REASON }))
        .status,
    ).toBe(403);
    expect((await get('/competitions/nile-winter-cup/manage', ref)).status).toBe(404);
    expect(await actions(c.id)).toEqual(
      expect.arrayContaining([
        'competition.staff_appointed',
        'competition.staff_revoked',
        'competition.published',
      ]),
    );

    // The database refuses the organizer as staff even if the service were bypassed.
    const [o] = await h.db.select({ id: users.id }).from(users).where(eq(users.username, 'org_st'));
    await rejectsWith(
      h.db.execute(
        sql`INSERT INTO competition_staff (competition_id, user_id, role, granted_at, grant_reason) VALUES (${c.id}, ${o!.id}, 'referee', now(), 'direct')`,
      ),
      /organizer cannot be competition staff/,
    );
  });

  it('outsiders see nothing; admins with an MFA session can act on any competition', async () => {
    const org = await organizer('org_a');
    await create(org);
    const outsider = await enableMfa(h, await verifiedUser(h, 'random_user'));
    expect((await get('/competitions/nile-winter-cup/manage', outsider)).status).toBe(404);
    expect(
      (await post(outsider, '/competitions/nile-winter-cup/publish', { version: 1 })).status,
    ).toBe(404);
    const adm = await admin(h);
    expect((await get('/competitions/nile-winter-cup/manage', adm)).body.canManage).toBe(true);
    expect((await post(adm, '/competitions/nile-winter-cup/publish', { version: 1 })).status).toBe(
      200,
    );
  });

  it('a suspended organizer cannot change their competitions', async () => {
    const org = await organizer('org_x2');
    await create(org);
    await h.db.update(organizerProfiles).set({ status: 'suspended' });
    expect(
      (await post(org, '/competitions/nile-winter-cup/publish', { version: 1 })).body.code,
    ).toBe('ORGANIZER_REQUIRED');
  });
});

describe('privacy', () => {
  it('competition responses never carry anyone’s Game ID', async () => {
    const org = await organizer('org_p', 'verified', true);
    const result = await h.db.execute<{ game_id: string }>(
      sql`SELECT p.game_id FROM player_profiles p JOIN users u ON u.id = p.user_id WHERE u.username = 'org_p'`,
    );
    const gameId = result.rows[0]!.game_id;
    await create(org, { visibility: 'public' });
    await post(org, '/competitions/nile-winter-cup/publish', { version: 1 });
    for (const res of [
      await get('/competitions'),
      await get('/competitions/nile-winter-cup'),
      await get('/competitions/nile-winter-cup/manage', org),
      await get('/me/competitions', org),
    ]) {
      expect(res.status).toBe(200);
      expect(res.text).toContain('org_p');
      expect(res.text).not.toContain(gameId);
    }
    expect(await h.db.select().from(competitions)).toHaveLength(1);
  });
});
