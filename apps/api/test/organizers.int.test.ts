import { ORGANIZER_POLICY_VERSION } from '@efp/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  auditLogs,
  organizerApplications,
  organizerProfiles,
  userRoles,
  users,
} from '../src/db/schema';
import {
  Actor,
  admin,
  API,
  enableMfa,
  MfaActor,
  moderator,
  nextTotp,
  owner,
  player,
} from './fixtures';
import { createHarness, Harness } from './harness';

let h: Harness;
const DAY = 24 * 3_600_000;
const REASON = 'Ran two well-documented cups, references checked';
const EVIDENCE = [
  {
    name: 'Nile Winter Cup 2025',
    url: 'https://example.com/cups/nile-2025',
    role: 'Head organizer',
  },
  {
    name: 'Delta League Season 3',
    url: 'https://example.com/leagues/delta-3',
    role: 'Organizer and referee',
  },
];
const STATEMENT =
  'I have organized eFootball competitions for three years and want to run rated cups here.';

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

async function stepUp(a: MfaActor): Promise<void> {
  const res = await h.http
    .post(`${API}/auth/step-up`)
    .set('Cookie', a.cookie)
    .send({ code: nextTotp(h, a.secret) });
  expect(res.status).toBe(204);
}

async function uid(username: string): Promise<string> {
  const [u] = await h.db.select().from(users).where(eq(users.username, username));
  return u!.id;
}

/** Makes the account look older than it is (account age is a review criterion). */
async function age(username: string, days: number): Promise<void> {
  await h.db
    .update(users)
    .set({ createdAt: new Date(h.clock.now().getTime() - days * DAY) })
    .where(eq(users.username, username));
}

/** A player with MFA and a verified Game ID, verified by `reviewer`. */
async function verifiedPlayer(username: string, reviewer: MfaActor): Promise<MfaActor> {
  const p = await enableMfa(h, await player(h, username));
  await h.http
    .post(`${API}/me/game-id/verification`)
    .set('Cookie', p.cookie)
    .send({ method: 'live_call' });
  const id = (await h.http.get(`${API}/me/game-id`).set('Cookie', p.cookie)).body.request.id;
  await stepUp(reviewer);
  const res = await h.http
    .post(`${API}/admin/game-id/verifications/${id}/approve`)
    .set('Cookie', reviewer.cookie)
    .send({ reason: 'Watched the code on a video call' });
  expect(res.status, JSON.stringify(res.body)).toBe(204);
  return p;
}

const mine = (a: Actor) => h.http.get(`${API}/me/organizer`).set('Cookie', a.cookie);
const accept = (a: Actor, version = ORGANIZER_POLICY_VERSION) =>
  h.http.post(`${API}/me/organizer/policy`).set('Cookie', a.cookie).send({ version });
const apply = (a: Actor, body: object = {}) =>
  h.http
    .post(`${API}/me/organizer/applications`)
    .set('Cookie', a.cookie)
    .send({ experience: 'external', evidence: EVIDENCE, statement: STATEMENT, ...body });
const adminView = (a: Actor) => h.http.get(`${API}/admin/organizers`).set('Cookie', a.cookie);
const post = (a: Actor, path: string, body: object) =>
  h.http.post(`${API}/admin/organizers/${path}`).set('Cookie', a.cookie).send(body);

async function candidate(username: string, reviewer: MfaActor): Promise<MfaActor> {
  const p = await verifiedPlayer(username, reviewer);
  await age(username, 40);
  expect((await accept(p)).status).toBe(204);
  return p;
}

async function applicationId(a: Actor): Promise<string> {
  return (await mine(a)).body.application.id as string;
}

async function tier(username: string) {
  const [p] = await h.db
    .select()
    .from(organizerProfiles)
    .where(eq(organizerProfiles.userId, await uid(username)));
  return p ? { tier: p.tier, status: p.status } : null;
}

describe('Community organizers', () => {
  it('accepting the current policy with MFA on makes a Community organizer', async () => {
    const p = await player(h, 'no_mfa');
    expect((await accept(p)).body.code).toBe('MFA_ENROLLMENT_REQUIRED');
    const withMfa = await enableMfa(h, p);
    expect((await accept(withMfa, '2020-01-01')).status).toBe(400); // only the current version
    expect((await accept(withMfa)).status).toBe(204);
    const res = await mine(withMfa);
    expect(res.body).toMatchObject({ tier: 'community', status: 'active', policyAccepted: true });
  });
});

describe('Verified Organizer applications', () => {
  it('all criteria met: apply, an admin approves, the person is Verified', async () => {
    const m = await moderator(h);
    const a = await admin(h);
    const p = await candidate('organizer_one', m);
    expect((await apply(p)).status).toBe(201);
    expect((await apply(p)).body.code).toBe('ORGANIZER_APPLICATION_OPEN');

    // Moderators can see the queue but not decide.
    const view = await adminView(m);
    expect(view.status).toBe(200);
    const item = view.body.applications[0];
    expect(item.criteria.every((c: { met: boolean }) => c.met)).toBe(true);
    await stepUp(m);
    expect((await post(m, `applications/${item.id}/approve`, { reason: REASON })).status).toBe(403);

    await stepUp(a);
    expect((await post(a, `applications/${item.id}/approve`, { reason: REASON })).status).toBe(204);
    expect(await tier('organizer_one')).toEqual({ tier: 'verified', status: 'active' });
    // Never a platform role.
    expect(
      await h.db
        .select()
        .from(userRoles)
        .where(eq(userRoles.userId, await uid('organizer_one'))),
    ).toHaveLength(0);
  });

  it('identity, MFA, policy and a clean record are required to apply, and listed when missing', async () => {
    const p = await enableMfa(h, await player(h, 'unverified_org'));
    expect((await apply(p)).body.code).toBe('ORGANIZER_POLICY_REQUIRED');
    await accept(p);
    const res = await apply(p);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('ORGANIZER_NOT_ELIGIBLE');
    expect(Object.keys(res.body.errors)).toEqual(['gameIdVerified']);
  });

  it('platform experience waits for competitions (Phase 03)', async () => {
    const m = await moderator(h);
    const p = await candidate('platform_path', m);
    const res = await apply(p, { experience: 'platform', evidence: [] });
    expect(res.body.code).toBe('NOT_AVAILABLE_YET');
  });

  it('account age and experience: an admin can not waive them, the owner can with a reason', async () => {
    const o = await owner(h, 'the_owner');
    const a = await admin(h);
    const m = await moderator(h);
    const p = await verifiedPlayer('new_but_known', m);
    await accept(p); // account is new and only one competition is evidenced
    expect((await apply(p, { evidence: [EVIDENCE[0]] })).status).toBe(201);
    const id = await applicationId(p);

    await stepUp(a);
    const plain = await post(a, `applications/${id}/approve`, { reason: REASON });
    expect(plain.status).toBe(422);
    expect(Object.keys(plain.body.errors).sort()).toEqual(['accountAge', 'experience']);
    const byAdmin = await post(a, `applications/${id}/approve`, {
      reason: REASON,
      exceptions: {
        accountAge: true,
        experience: true,
        reason: 'Well-known organizer from another platform',
      },
    });
    expect(byAdmin.status).toBe(403);

    await stepUp(o);
    const byOwner = await post(o, `applications/${id}/approve`, {
      reason: REASON,
      exceptions: {
        accountAge: true,
        experience: true,
        reason: 'Well-known organizer from another platform',
      },
    });
    expect(byOwner.status, JSON.stringify(byOwner.body)).toBe(204);
    expect(await tier('new_but_known')).toEqual({ tier: 'verified', status: 'active' });
    const [log] = await h.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'organizer.verified_approved'));
    expect(log!.metadata).toMatchObject({ exceptions: { accountAge: true, experience: true } });
  });

  it('an exception never bypasses identity or MFA', async () => {
    const o = await owner(h, 'the_owner');
    const p = await enableMfa(h, await player(h, 'no_identity'));
    await accept(p);
    // Can't even apply without a verified Game ID; and the owner can't approve around it.
    expect((await apply(p)).status).toBe(422);
    const [u] = await h.db.select().from(users).where(eq(users.username, 'no_identity'));
    // An application as if the identity had been verified when applying and lost since.
    await h.db.insert(organizerApplications).values({
      userId: u!.id,
      experience: 'external',
      evidence: [],
      statement: STATEMENT,
      policyVersion: ORGANIZER_POLICY_VERSION,
    });
    const id = await applicationId(p);
    await stepUp(o);
    const res = await post(o, `applications/${id}/approve`, {
      reason: REASON,
      exceptions: { accountAge: true, experience: true, reason: 'Trying to waive identity too' },
    });
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.errors)).toEqual(['gameIdVerified']);
  });

  it('rejection: wait 30 days to reapply; appeal once, decided by someone else', async () => {
    const a = await admin(h, 'admin_one');
    const a2 = await admin(h, 'admin_two');
    const m = await moderator(h);
    const p = await candidate('rejected_org', m);
    await apply(p);
    await stepUp(a);
    expect(
      (
        await post(a, `applications/${await applicationId(p)}/reject`, {
          reason: 'Evidence links did not open',
        })
      ).status,
    ).toBe(204);
    expect((await apply(p)).body.code).toBe('ORGANIZER_REAPPLY_WAIT');

    expect((await mine(p)).body.appealable).toMatchObject({ kind: 'application_rejected' });
    const ap = await h.http
      .post(`${API}/me/organizer/appeal`)
      .set('Cookie', p.cookie)
      .send({ statement: 'The links work now; the host was down that day.' });
    expect(ap.status).toBe(204);
    const appeal = (await adminView(a)).body.appeals[0];
    expect(appeal.conflictOfInterest).toBe(true);
    await stepUp(a);
    expect(
      (
        await post(a, `appeals/${appeal.id}/decide`, {
          outcome: 'overturned',
          reason: 'Links checked again',
        })
      ).body.code,
    ).toBe('REVIEWER_CONFLICT');
    await stepUp(a2);
    expect(
      (
        await post(a2, `appeals/${appeal.id}/decide`, {
          outcome: 'overturned',
          reason: 'Links checked again',
        })
      ).status,
    ).toBe(204);
  });

  it('nobody decides their own application', async () => {
    const o = await owner(h, 'the_owner');
    const a = await admin(h, 'org_admin');
    await h.http
      .post(`${API}/me/player-profile`)
      .set('Cookie', a.cookie)
      .send({ gameId: 'ORG-ADMIN-1', displayName: 'Org Admin', countryCode: 'EG' });
    await h.http
      .post(`${API}/me/game-id/verification`)
      .set('Cookie', a.cookie)
      .send({ method: 'live_call' });
    const vid = (await h.http.get(`${API}/me/game-id`).set('Cookie', a.cookie)).body.request.id;
    await stepUp(o);
    await h.http
      .post(`${API}/admin/game-id/verifications/${vid}/approve`)
      .set('Cookie', o.cookie)
      .send({ reason: 'Seen on a live call with me' });
    await age('org_admin', 40);
    await accept(a);
    expect((await apply(a)).status).toBe(201);
    await stepUp(a);
    expect(
      (await post(a, `applications/${await applicationId(a)}/approve`, { reason: REASON })).body
        .code,
    ).toBe('REVIEWER_CONFLICT');
  });
});

describe('suspension and revocation', () => {
  async function verifiedOrganizer(username: string, a: MfaActor, m: MfaActor) {
    const p = await candidate(username, m);
    await apply(p);
    await stepUp(a);
    expect(
      (await post(a, `applications/${await applicationId(p)}/approve`, { reason: REASON })).status,
    ).toBe(204);
    return p;
  }

  it('suspend, reinstate, revoke, and an overturned revocation restores Verified', async () => {
    const a = await admin(h, 'admin_one');
    const a2 = await admin(h, 'admin_two');
    const m = await moderator(h);
    const p = await verifiedOrganizer('standing', a, m);
    await stepUp(a);
    expect(
      (await post(a, 'standing/suspend', { reason: 'Left a final unplayed for a week' })).status,
    ).toBe(204);
    expect(await tier('standing')).toEqual({ tier: 'verified', status: 'suspended' });
    expect(
      (await post(a, 'standing/suspend', { reason: 'Left a final unplayed for a week' })).body.code,
    ).toBe('ORGANIZER_STATE');
    expect(
      (await post(a, 'standing/reinstate', { reason: 'Final rescheduled and played' })).status,
    ).toBe(204);
    expect(
      (
        await post(a, 'standing/revoke', {
          reason: 'Changed a result without the correction process',
        })
      ).status,
    ).toBe(204);
    expect(await tier('standing')).toEqual({ tier: 'community', status: 'active' });

    await h.http
      .post(`${API}/me/organizer/appeal`)
      .set('Cookie', p.cookie)
      .send({ statement: 'The result was corrected with both captains agreeing.' });
    const appeal = (await adminView(a2)).body.appeals[0];
    await stepUp(a2);
    expect(
      (
        await post(a2, `appeals/${appeal.id}/decide`, {
          outcome: 'overturned',
          reason: 'Both captains confirmed it',
        })
      ).status,
    ).toBe(204);
    expect(await tier('standing')).toEqual({ tier: 'verified', status: 'active' });
  });

  it('a suspension needs step-up and a reason; moderators can not', async () => {
    const a = await admin(h);
    const m = await moderator(h);
    await verifiedOrganizer('target_org', a, m);
    h.clock.advance(10 * 60 * 1000);
    expect((await post(a, 'target_org/suspend', { reason: 'Reason long enough' })).body.code).toBe(
      'STEP_UP_REQUIRED',
    );
    await stepUp(a);
    expect((await post(a, 'target_org/suspend', { reason: 'short' })).status).toBe(400);
    await stepUp(m);
    expect((await post(m, 'target_org/suspend', { reason: 'Reason long enough' })).status).toBe(
      403,
    );
  });
});

describe('Official Organizers (O-115)', () => {
  it('only the owner appoints, with step-up and a reason; it takes effect at once and the owner is told', async () => {
    const o = await owner(h, 'the_owner');
    const a = await admin(h);
    const m = await moderator(h);
    const p = await candidate('official_one', m);

    await stepUp(a);
    expect(
      (await post(a, 'official_one/official', { reason: 'Runs the national qualifiers' })).status,
    ).toBe(403);
    h.clock.advance(10 * 60 * 1000);
    expect(
      (await post(o, 'official_one/official', { reason: 'Runs the national qualifiers' })).body
        .code,
    ).toBe('STEP_UP_REQUIRED');
    await stepUp(o);
    expect(
      (await post(o, 'official_one/official', { reason: 'Runs the national qualifiers' })).status,
    ).toBe(204);
    expect(await tier('official_one')).toEqual({ tier: 'official', status: 'active' });
    await h.drainJobs();
    expect(
      h.mailer.sent.some(
        (x) =>
          x.to === 'the_owner@example.com' &&
          x.subject.includes('official_one is now an Official Organizer'),
      ),
    ).toBe(true);

    // No platform administration: the admin area stays closed to them.
    expect(
      await h.db
        .select()
        .from(userRoles)
        .where(eq(userRoles.userId, await uid('official_one'))),
    ).toHaveLength(0);
    expect((await h.http.get(`${API}/admin/overview`).set('Cookie', p.cookie)).status).toBe(403);
    expect((await h.http.get(`${API}/admin/organizers`).set('Cookie', p.cookie)).status).toBe(403);

    // Only the owner can change an Official organizer's standing.
    await stepUp(a);
    expect(
      (await post(a, 'official_one/suspend', { reason: 'Trying to suspend an official' })).status,
    ).toBe(403);

    // Removal is immediate and returns them to Community (they never had Verified approval).
    await stepUp(o);
    expect(
      (
        await post(o, 'official_one/official/remove', {
          reason: 'Qualifiers handed to the federation',
        })
      ).status,
    ).toBe(204);
    expect(await tier('official_one')).toEqual({ tier: 'community', status: 'active' });
  });

  it('requires a verified Game ID and MFA, never waived', async () => {
    const o = await owner(h, 'the_owner');
    const p = await enableMfa(h, await player(h, 'no_id_official'));
    await accept(p);
    await stepUp(o);
    const res = await post(o, 'no_id_official/official', { reason: 'Trying without identity' });
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.errors)).toEqual(['gameIdVerified']);
  });

  it('a Verified organizer appointed Official goes back to Verified when removed', async () => {
    const o = await owner(h, 'the_owner');
    const a = await admin(h);
    const m = await moderator(h);
    const p = await candidate('climber', m);
    await apply(p);
    await stepUp(a);
    await post(a, `applications/${await applicationId(p)}/approve`, { reason: REASON });
    await stepUp(o);
    await post(o, 'climber/official', { reason: 'Promoted for the official league' });
    await post(o, 'climber/official/remove', { reason: 'League season is over now' });
    expect(await tier('climber')).toEqual({ tier: 'verified', status: 'active' });
  });
});
