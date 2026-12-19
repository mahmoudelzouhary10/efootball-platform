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

describe('participation (P03-08)', () => {
  it('reports every blocker from the server checks, then the entry once registered', async () => {
    const org = await organizer();
    await openCompetition(org, { requiresVerifiedGameId: true });
    // No profile yet.
    const bare = await verifiedUser(h, 'no_prof');
    let res = await get(`/competitions/${SLUG}/participation`, bare);
    expect(res.status).toBe(200);
    expect(res.body.blockers.map((b: { code: string }) => b.code)).toEqual(
      expect.arrayContaining(['no_profile']),
    );
    expect(res.body.canRegister).toBe(false);
    // A profile without a verified Game ID.
    const p = await player(h, 'part_one');
    res = await get(`/competitions/${SLUG}/participation`, p);
    expect(res.body.blockers).toEqual([
      { code: 'game_id_unverified', message: 'A verified Game ID is required' },
    ]);
    await verify('part_one');
    res = await get(`/competitions/${SLUG}/participation`, p);
    expect(res.body).toMatchObject({ canRegister: true, blockers: [], entry: null });
    expect((await register(p)).status).toBe(201);
    res = await get(`/competitions/${SLUG}/participation`, p);
    expect(res.body.entry).toMatchObject({ status: 'confirmed' });
    expect(res.body.blockers.map((b: { code: string }) => b.code)).toEqual(['already_registered']);
    // The organizer is told why they cannot enter, and can manage.
    res = await get(`/competitions/${SLUG}/participation`, org);
    expect(res.body.canManage).toBe(true);
    expect(res.body.blockers.map((b: { code: string }) => b.code)).toContain('staff_conflict');
    // Signed out: refused (the page shows the sign-in step itself).
    expect((await get(`/competitions/${SLUG}/participation`)).status).toBe(401);
  });

  it('publishes the rule history and previews a plan without writing', async () => {
    const org = await organizer();
    await openCompetition(org);
    const pub = await get(`/competitions/${SLUG}`);
    expect(pub.body.ruleHistory).toEqual([
      expect.objectContaining({ versionNo: 1, critical: true }),
    ]);
    const now = h.clock.now().getTime();
    const preview = await post(org, '/competitions/preview', {
      name: 'Preview Cup',
      slug: 'preview-cup',
      entryType: 'individual',
      visibility: 'public',
      timezone: 'Africa/Cairo',
      registrationOpensAt: new Date(now + DAY).toISOString(),
      registrationClosesAt: new Date(now + 2 * DAY).toISOString(),
      rules: rules({ capacity: 16 }),
    });
    expect(preview.status, JSON.stringify(preview.body)).toBe(200);
    expect(preview.body).toEqual({
      capacityReview: 'not_needed',
      projection: { rounds: 4, fixtures: 15, games: 15, maxFixturesPerEntry: 4 },
    });
    const bad = await post(org, '/competitions/preview', {
      name: 'Preview Cup',
      slug: 'preview-cup',
      entryType: 'clan',
      visibility: 'public',
      timezone: 'Africa/Cairo',
      registrationOpensAt: new Date(now + DAY).toISOString(),
      registrationClosesAt: new Date(now + 2 * DAY).toISOString(),
      rules: rules(),
    });
    expect(bad.status).toBe(422);
    expect(bad.body.errors['rules.roster']).toBeDefined();
    expect((await get('/competitions/preview-cup')).status).toBe(404);
  });
});
