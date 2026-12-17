import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { APP_CONFIG, AppConfig } from '../src/config/env';
import {
  auditLogs,
  gameIdentities,
  gameIdentityEvents,
  playerProfiles,
  users,
} from '../src/db/schema';
import { GameIdentityService } from '../src/modules/verification/game-identity.service';
import {
  Actor,
  addMember,
  admin,
  API,
  approvedClan,
  MfaActor,
  moderator,
  nextTotp,
  player,
  pngBuffer,
} from './fixtures';
import { createHarness, Harness } from './harness';

let h: Harness;
let service: GameIdentityService;
let cfg: AppConfig;
const HOUR = 3_600_000;
const REASON = 'Saw the code change live on the recording';

beforeAll(async () => {
  h = await createHarness();
  service = h.app.get(GameIdentityService);
  cfg = h.app.get(APP_CONFIG);
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
  cfg.GAME_ID_LIVE_CHALLENGE_ENABLED = false;
});

const me = (a: Actor) => h.http.get(`${API}/me/game-id`).set('Cookie', a.cookie);
const start = (a: Actor, method: string) =>
  h.http.post(`${API}/me/game-id/verification`).set('Cookie', a.cookie).send({ method });
const submit = (a: Actor, body: object) =>
  h.http.post(`${API}/me/game-id/verification/submit`).set('Cookie', a.cookie).send(body);
const queue = (a: Actor) => h.http.get(`${API}/admin/game-id/queue`).set('Cookie', a.cookie);
const decide = (a: Actor, id: string, verb: 'approve' | 'reject', reason = REASON) =>
  h.http
    .post(`${API}/admin/game-id/verifications/${id}/${verb}`)
    .set('Cookie', a.cookie)
    .send({ reason });

async function stepUp(a: MfaActor): Promise<void> {
  const res = await h.http
    .post(`${API}/auth/step-up`)
    .set('Cookie', a.cookie)
    .send({ code: nextTotp(h, a.secret) });
  expect(res.status).toBe(204);
}

async function evidence(a: Actor): Promise<{ id: string; url: string }> {
  const res = await h.http
    .post(`${API}/media/images?kind=verification_evidence`)
    .set('Cookie', a.cookie)
    .attach('file', await pngBuffer(390, 844), { filename: 'shot.png', contentType: 'image/png' });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { id: res.body.id, url: res.body.url };
}

/** A player with a recording submitted, waiting in the queue. Returns the request id. */
async function submitted(p: Actor): Promise<string> {
  expect((await start(p, 'recording')).status).toBe(204);
  const file = await evidence(p);
  const res = await submit(p, {
    evidenceMediaIds: [file.id],
    recordingUrl: 'https://videos.example.com/unlisted/abc',
    note: 'Recorded on my phone',
  });
  expect(res.status, JSON.stringify(res.body)).toBe(204);
  return (await me(p)).body.request.id as string;
}

async function identityOf(username: string) {
  const [u] = await h.db.select().from(users).where(eq(users.username, username));
  return h.db
    .select()
    .from(gameIdentities)
    .where(eq(gameIdentities.userId, u!.id))
    .orderBy(gameIdentities.createdAt);
}

async function profileVerified(username: string): Promise<boolean> {
  const res = await h.http.get(`${API}/players/${username}`);
  return res.body.gameIdVerified as boolean;
}

describe('the verification lifecycle', () => {
  it('a new profile starts Unverified, with a history entry', async () => {
    const p = await player(h, 'newbie');
    const res = await me(p);
    expect(res.status).toBe(200);
    expect(res.body.identity).toMatchObject({ status: 'unverified' });
    expect(res.body.history).toHaveLength(1);
    expect(res.body.config.challengeTtlHours).toBe(48);
  });

  it('recording: start, submit evidence, a reviewer approves, the profile shows verified', async () => {
    const p = await player(h, 'recorder');
    const m = await moderator(h);
    expect((await start(p, 'recording')).status).toBe(204);
    const mine = await me(p);
    expect(mine.body.identity.status).toBe('pending_verification');
    expect(mine.body.request.challengeCode).toMatch(/^EFP-[A-HJ-NP-Z2-9]{5}$/);
    // The challenge expires after the configured time (48 h by default).
    const ttl = new Date(mine.body.request.expiresAt).getTime() - h.clock.now().getTime();
    expect(Math.round(ttl / HOUR)).toBe(48);

    // A recording needs the recording.
    expect((await submit(p, {})).status).toBe(400);
    const file = await evidence(p);
    expect(
      (await submit(p, { evidenceMediaIds: [file.id], recordingUrl: 'https://v.example.com/a' }))
        .status,
    ).toBe(204);
    const id = mine.body.request.id as string;

    const q = await queue(m);
    expect(q.status).toBe(200);
    expect(q.body.verifications[0]).toMatchObject({
      id,
      username: 'recorder',
      method: 'recording',
      status: 'submitted',
      conflictOfInterest: false,
    });
    expect(q.body.verifications[0].evidenceUrls[0]).toMatch(/^\/api\/v1\/verification\/evidence\//);

    await stepUp(m);
    expect((await decide(m, id, 'approve')).status).toBe(204);
    expect((await me(p)).body.identity.status).toBe('verified');
    expect(await profileVerified('recorder')).toBe(true);
    expect(await service.isVerified((await identityOf('recorder'))[0]!.userId)).toBe(true);

    const actions = (await h.db.select().from(auditLogs)).map((r) => r.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'game_id.verification_started',
        'game_id.verification_submitted',
        'game_id.verified',
      ]),
    );
    const history = (await me(p)).body.history.map((e: { to: string }) => e.to);
    expect(history).toEqual(['verified', 'pending_verification', 'unverified']);
  });

  it('a recording can not be approved before it is sent', async () => {
    const p = await player(h, 'not_yet');
    const m = await moderator(h);
    await start(p, 'recording');
    const id = (await me(p)).body.request.id;
    await stepUp(m);
    expect((await decide(m, id, 'approve')).status).toBe(409);
  });

  it('live call: the reviewer can approve after the call without an upload', async () => {
    const p = await player(h, 'caller');
    const m = await moderator(h);
    expect((await start(p, 'live_call')).status).toBe(204);
    const id = (await me(p)).body.request.id;
    await stepUp(m);
    expect(
      (await decide(m, id, 'approve', 'Watched the team name change on a video call')).status,
    ).toBe(204);
    expect((await me(p)).body.identity.status).toBe('verified');
  });

  it('the live in-game challenge is off until the in-game facts are confirmed (O-18)', async () => {
    const p = await player(h, 'challenger');
    const off = await start(p, 'live_challenge');
    expect(off.status).toBe(409);
    expect(off.body.code).toBe('VERIFICATION_METHOD_DISABLED');
    expect((await me(p)).body.config.methods).toContainEqual({
      method: 'live_challenge',
      enabled: false,
    });

    cfg.GAME_ID_LIVE_CHALLENGE_ENABLED = true;
    expect((await start(p, 'live_challenge')).status).toBe(204);
  });

  it('challenge format is configurable', async () => {
    const before = { prefix: cfg.GAME_ID_CHALLENGE_PREFIX, length: cfg.GAME_ID_CHALLENGE_LENGTH };
    cfg.GAME_ID_CHALLENGE_PREFIX = 'ARENA';
    cfg.GAME_ID_CHALLENGE_LENGTH = 8;
    expect(service.newChallengeCode()).toMatch(/^ARENA-[A-HJ-NP-Z2-9]{8}$/);
    cfg.GAME_ID_CHALLENGE_PREFIX = '';
    expect(service.newChallengeCode()).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    cfg.GAME_ID_CHALLENGE_PREFIX = before.prefix;
    cfg.GAME_ID_CHALLENGE_LENGTH = before.length;
  });

  it('expired challenges go back to the previous status and can not be approved', async () => {
    const p = await player(h, 'late_one');
    const m = await moderator(h);
    const id = await submitted(p);
    h.clock.advance(48 * HOUR + 1000);
    expect(await service.expireDue()).toBe(1);
    expect((await me(p)).body.identity.status).toBe('unverified');
    await stepUp(m);
    expect((await decide(m, id, 'approve')).status).toBe(409);
    // A new challenge has a new code.
    const old = (await me(p)).body.request.challengeCode;
    await start(p, 'recording');
    expect((await me(p)).body.request.challengeCode).not.toBe(old);
  });

  it('the player can cancel an open verification', async () => {
    const p = await player(h, 'changed_mind');
    await start(p, 'recording');
    expect(
      (await h.http.post(`${API}/me/game-id/verification/cancel`).set('Cookie', p.cookie)).status,
    ).toBe(204);
    expect((await me(p)).body.identity.status).toBe('unverified');
  });

  it('only one open verification at a time, and a verified ID can not be started again', async () => {
    const p = await player(h, 'eager');
    const m = await moderator(h);
    await start(p, 'live_call');
    expect((await start(p, 'live_call')).body.code).toBe('VERIFICATION_OPEN');
    const id = (await me(p)).body.request.id;
    await stepUp(m);
    await decide(m, id, 'approve');
    expect((await start(p, 'live_call')).body.code).toBe('VERIFICATION_NOT_ALLOWED');
  });

  it('never asks for game credentials: extra fields are refused', async () => {
    const p = await player(h, 'careful');
    await start(p, 'recording');
    const res = await submit(p, { konamiPassword: 'x', recordingUrl: 'https://v.example.com/1' });
    expect(res.status).toBe(400);
    const http = await submit(p, { recordingUrl: 'http://v.example.com/1' });
    expect(http.status).toBe(400); // https only
  });
});

describe('evidence stays private', () => {
  it('only the uploader and reviewers see it; the public media route and others get 404', async () => {
    const p = await player(h, 'shot_owner');
    const other = await player(h, 'nosy');
    const m = await moderator(h);
    await start(p, 'recording');
    const file = await evidence(p);
    await submit(p, { evidenceMediaIds: [file.id] });

    const asOwner = await h.http.get(file.url.replace('/api/v1', API)).set('Cookie', p.cookie);
    expect(asOwner.status).toBe(200);
    expect(asOwner.headers['cache-control']).toBe('private, no-store');
    expect(
      (await h.http.get(file.url.replace('/api/v1', API)).set('Cookie', m.cookie)).status,
    ).toBe(200);
    expect(
      (await h.http.get(file.url.replace('/api/v1', API)).set('Cookie', other.cookie)).status,
    ).toBe(404);
    expect((await h.http.get(file.url.replace('/api/v1', API))).status).toBe(401);
    expect((await h.http.get(`${API}/media/${file.id}`)).status).toBe(404);
  });

  it("a player can't attach someone else's upload", async () => {
    const p = await player(h, 'thief');
    const victim = await player(h, 'victim');
    const file = await evidence(victim);
    await start(p, 'recording');
    expect((await submit(p, { evidenceMediaIds: [file.id] })).status).toBe(400);
  });
});

describe('reviewers', () => {
  it('need the review permission, a fresh code and a reason', async () => {
    const p = await player(h, 'subject');
    const other = await player(h, 'random');
    const m = await moderator(h);
    const id = await submitted(p);
    expect((await queue(other)).status).toBe(403);
    h.clock.advance(10 * 60 * 1000);
    expect((await decide(m, id, 'approve')).body.code).toBe('STEP_UP_REQUIRED');
    await stepUp(m);
    expect((await decide(m, id, 'approve', 'ok')).status).toBe(400);
  });

  it("can't review themselves", async () => {
    const m = await moderator(h, 'self_mod');
    await h.http
      .post(`${API}/me/player-profile`)
      .set('Cookie', m.cookie)
      .send({ gameId: 'SELF-MOD-01', displayName: 'Self Mod', countryCode: 'EG' });
    const id = await submitted(m);
    expect((await queue(m)).body.verifications[0].conflictOfInterest).toBe(true);
    await stepUp(m);
    expect((await decide(m, id, 'approve')).body.code).toBe('REVIEWER_CONFLICT');
  });

  it("can't review a player in their own clan", async () => {
    const a = await admin(h);
    const leader = await player(h, 'clan_lead');
    const m = await moderator(h, 'clan_mod');
    await h.http
      .post(`${API}/me/player-profile`)
      .set('Cookie', m.cookie)
      .send({ gameId: 'CLAN-MOD-01', displayName: 'Clan Mod', countryCode: 'EG' });
    const tag = await approvedClan(h, leader, a);
    await addMember(h, tag, leader, m);
    const id = await submitted(leader);
    expect((await queue(m)).body.verifications[0].conflictOfInterest).toBe(true);
    await stepUp(m);
    expect((await decide(m, id, 'approve')).body.code).toBe('REVIEWER_CONFLICT');
    // Someone outside the clan can.
    await stepUp(a);
    expect((await decide(a, id, 'approve')).status).toBe(204);
  });
});

describe('rejection, appeal, revocation', () => {
  it('a rejection can be appealed once; the original reviewer can not decide the appeal', async () => {
    const p = await player(h, 'appealer');
    const m = await moderator(h);
    const a = await admin(h);
    const id = await submitted(p);
    await stepUp(m);
    expect((await decide(m, id, 'reject', 'The code is not visible in the recording')).status).toBe(
      204,
    );
    expect((await me(p)).body.identity.status).toBe('rejected');
    expect((await me(p)).body.request.canAppeal).toBe(true);

    const appeal = await h.http
      .post(`${API}/me/game-id/appeal`)
      .set('Cookie', p.cookie)
      .send({ statement: 'The code appears at 0:42, the video was just dark there.' });
    expect(appeal.status).toBe(204);
    const again = await h.http
      .post(`${API}/me/game-id/appeal`)
      .set('Cookie', p.cookie)
      .send({ statement: 'Second try at the same appeal, please look again.' });
    expect(again.body.code).toBe('APPEAL_NOT_ALLOWED');

    const q = await queue(m);
    const item = q.body.appeals[0];
    expect(item).toMatchObject({
      kind: 'rejection',
      decidedBy: 'site_mod',
      conflictOfInterest: true,
    });
    const decideAppeal = (actor: Actor, outcome: string) =>
      h.http
        .post(`${API}/admin/game-id/appeals/${item.id}/decide`)
        .set('Cookie', actor.cookie)
        .send({ outcome, reason: 'Checked the recording at 0:42 again' });
    expect((await decideAppeal(m, 'overturned')).body.code).toBe('REVIEWER_CONFLICT');
    await stepUp(a);
    expect((await decideAppeal(a, 'overturned')).status).toBe(204);
    expect((await me(p)).body.identity.status).toBe('verified');
  });

  it('revoking needs an admin (not a moderator) and step-up; a revoked ID can only be appealed', async () => {
    const p = await player(h, 'revokee');
    const m = await moderator(h);
    const a = await admin(h);
    await start(p, 'live_call');
    await stepUp(m);
    await decide(m, (await me(p)).body.request.id, 'approve');
    const identityId = (await me(p)).body.identity.id;
    const revoke = (actor: Actor) =>
      h.http
        .post(`${API}/admin/game-id/identities/${identityId}/revoke`)
        .set('Cookie', actor.cookie)
        .send({ reason: 'The account was shown to be shared with another player' });
    expect((await revoke(m)).status).toBe(403);
    await stepUp(a);
    expect((await revoke(a)).status).toBe(204);
    expect((await me(p)).body.identity.status).toBe('verification_revoked');
    expect(await profileVerified('revokee')).toBe(false);
    expect((await start(p, 'live_call')).body.code).toBe('VERIFICATION_NOT_ALLOWED');
    expect((await me(p)).body.request.canAppeal).toBe(true);
  });

  it('an admin can require a new verification', async () => {
    const p = await player(h, 'recheck');
    const m = await moderator(h);
    const a = await admin(h);
    await start(p, 'live_call');
    await stepUp(m);
    await decide(m, (await me(p)).body.request.id, 'approve');
    await stepUp(a);
    const res = await h.http
      .post(
        `${API}/admin/game-id/identities/${(await me(p)).body.identity.id}/require-reverification`,
      )
      .set('Cookie', a.cookie)
      .send({ reason: 'Random annual check of top-ranked players' });
    expect(res.status).toBe(204);
    expect((await me(p)).body.identity.status).toBe('reverification_required');
    expect((await start(p, 'live_call')).status).toBe(204);
  });
});

describe('Game ID changes keep history', () => {
  it('changing a verified ID closes the old identity as it was and requires verification again', async () => {
    const p = await player(h, 'mover');
    const m = await moderator(h);
    await start(p, 'live_call');
    await stepUp(m);
    await decide(m, (await me(p)).body.request.id, 'approve');
    const oldGameId = (await me(p)).body.identity.gameId;

    const change = await h.http
      .patch(`${API}/me/player-profile`)
      .set('Cookie', p.cookie)
      .send({ gameId: 'NEW-GAME-ID-9' });
    expect(change.status, JSON.stringify(change.body)).toBe(200);
    expect(change.body.gameIdVerified).toBe(false);

    const rows = await identityOf('mover');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ gameId: oldGameId, status: 'verified' });
    expect(rows[0]!.supersededAt).not.toBeNull();
    expect(rows[1]).toMatchObject({
      gameId: 'NEW-GAME-ID-9',
      status: 'reverification_required',
      supersededAt: null,
    });
    expect((await me(p)).body.identity.status).toBe('reverification_required');
  });

  it('changing the ID cancels an open verification of the old one', async () => {
    const p = await player(h, 'switcher');
    await start(p, 'recording');
    await h.http
      .patch(`${API}/me/player-profile`)
      .set('Cookie', p.cookie)
      .send({ gameId: 'SWITCHED-01' });
    const mine = await me(p);
    expect(mine.body.identity).toMatchObject({ gameId: 'SWITCHED-01', status: 'unverified' });
    expect(mine.body.request).toBeNull();
  });

  it('two profiles can never hold or verify the same Game ID at once', async () => {
    const p = await player(h, 'holder');
    const other = await player(h, 'copycat');
    const gameId = (await me(p)).body.identity.gameId;
    const res = await h.http
      .patch(`${API}/me/player-profile`)
      .set('Cookie', other.cookie)
      .send({ gameId });
    expect(res.status).toBe(409);
    // And the database refuses a second active claim even if the app had a bug.
    const [prof] = await h.db
      .select()
      .from(playerProfiles)
      .innerJoin(users, eq(users.id, playerProfiles.userId))
      .where(eq(users.username, 'copycat'));
    await expect(
      h.db.insert(gameIdentities).values({
        playerProfileId: prof!.player_profiles.id,
        userId: prof!.users.id,
        gameId,
        gameIdNormalized: gameId.replace(/[\s-]/g, '').toUpperCase(),
        status: 'pending_verification',
      }),
    ).rejects.toThrow();
  });
});

describe('ownership conflicts', () => {
  it('a claim is reviewed by a person; the holder must verify again; the ID is never transferred', async () => {
    const holder = await player(h, 'squatter');
    const claimant = await player(h, 'real_owner');
    const m = await moderator(h);
    await start(holder, 'live_call');
    await stepUp(m);
    await decide(m, (await me(holder)).body.request.id, 'approve');
    const gameId = (await me(holder)).body.identity.gameId;

    const claim = await h.http
      .post(`${API}/game-id/conflicts`)
      .set('Cookie', claimant.cookie)
      .send({ gameId, statement: 'This is my account, I have played on it since 2019.' });
    expect(claim.status).toBe(202);
    const dup = await h.http
      .post(`${API}/game-id/conflicts`)
      .set('Cookie', claimant.cookie)
      .send({ gameId, statement: 'Again: this is my account, I have played on it.' });
    expect(dup.body.code).toBe('CONFLICT_EXISTS');

    const list = await h.http.get(`${API}/admin/game-id/conflicts`).set('Cookie', m.cookie);
    const c = list.body.items[0];
    expect(c).toMatchObject({ claimant: 'real_owner', holder: 'squatter', status: 'open' });

    const decideAs = (a: Actor, outcome: string) =>
      h.http
        .post(`${API}/admin/game-id/conflicts/${c.id}/decide`)
        .set('Cookie', a.cookie)
        .send({ outcome, reason: 'The claimant showed purchase history for the account' });
    expect((await decideAs(m, 'revoked')).status).toBe(403); // moderators can't revoke
    expect((await decideAs(m, 'reverification_required')).status).toBe(204);

    expect((await me(holder)).body.identity).toMatchObject({
      gameId,
      status: 'reverification_required',
    });
    // Not transferred: the claimant's profile keeps its own ID.
    expect((await me(claimant)).body.identity.gameId).not.toBe(gameId);
    await h.drainJobs();
    expect(
      h.mailer.sent.some(
        (x) => x.to === 'real_owner@example.com' && x.subject.includes('ownership claim'),
      ),
    ).toBe(true);
  });

  it('a claim on an ID nobody holds says so', async () => {
    const claimant = await player(h, 'early_bird');
    const res = await h.http
      .post(`${API}/game-id/conflicts`)
      .set('Cookie', claimant.cookie)
      .send({ gameId: 'FREE-ID-777', statement: 'Nobody has this one yet but I want to check.' });
    expect(res.status).toBe(404);
  });
});

describe('eligibility (O-122)', () => {
  it('requires a verified Game ID only where the owner decided', async () => {
    const p = await player(h, 'eligible');
    const m = await moderator(h);
    const [u] = await h.db.select().from(users).where(eq(users.username, 'eligible'));
    for (const ctx of ['community_competition', 'clan_membership'] as const) {
      await expect(service.assertEligible(u!.id, ctx)).resolves.toBeUndefined();
    }
    for (const ctx of [
      'official_competition',
      'verified_organizer_rated_competition',
      'official_clan_roster',
      'official_ranking',
    ] as const) {
      await expect(service.assertEligible(u!.id, ctx)).rejects.toMatchObject({
        code: 'GAME_ID_VERIFICATION_REQUIRED',
      });
    }
    await start(p, 'live_call');
    await stepUp(m);
    await decide(m, (await me(p)).body.request.id, 'approve');
    await expect(service.assertEligible(u!.id, 'official_competition')).resolves.toBeUndefined();
  });
});

describe('history', () => {
  it('every change is an event with who and why', async () => {
    const p = await player(h, 'tracked');
    const m = await moderator(h);
    const id = await submitted(p);
    await stepUp(m);
    await decide(m, id, 'reject', 'Recording cuts away before the code');
    const [identity] = await identityOf('tracked');
    const events = await h.db
      .select()
      .from(gameIdentityEvents)
      .where(
        and(eq(gameIdentityEvents.identityId, identity!.id), isNull(gameIdentityEvents.fromStatus)),
      );
    expect(events).toHaveLength(1);
    const all = (await me(p)).body.history;
    expect(all[0]).toMatchObject({
      from: 'pending_verification',
      to: 'rejected',
      reason: 'Recording cuts away before the code',
    });
  });
});
