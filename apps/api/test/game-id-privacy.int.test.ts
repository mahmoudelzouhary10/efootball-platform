import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { normalizeGameId } from '@efp/contracts';
import { gameIdentities, users } from '../src/db/schema';
import { admin, API, approvedClan, moderator, player, pngBuffer, type Actor } from './fixtures';
import { createHarness, Harness } from './harness';

/**
 * Owner policy (17 Dec 2026): public profiles show the Game ID's verification status only.
 * The raw ID reaches its owner through the private /me routes and reviewers through their
 * permission-scoped queue, and nobody else: signed out, another player, or the owner reading
 * their own public page. Checked on the whole response text, not only on a field name.
 */
let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

const RAW = 'PRIV-ID 7788-QZ';
const NEW_RAW = 'PRIV-ID-9900-QZ';

/** No form of the ID in the response: as typed, normalized, or lowercased. */
function expectNoId(text: string, raw: string) {
  for (const form of [
    raw,
    normalizeGameId(raw),
    raw.toLowerCase(),
    normalizeGameId(raw).toLowerCase(),
  ])
    expect(text, `"${form}" leaked`).not.toContain(form);
}

const get = (path: string, a?: Actor) => {
  const req = h.http.get(`${API}${path}`);
  return a ? req.set('Cookie', a.cookie) : req;
};

describe('public profile: verification status only', () => {
  it('signed-out visitor, another player and the owner all get the status without the ID', async () => {
    const owner = await player(h, 'priv_owner', { gameId: RAW });
    const other = await player(h, 'priv_other');
    for (const viewer of [undefined, other, owner]) {
      const res = await get('/players/priv_owner', viewer);
      expect(res.status).toBe(200);
      expect(res.body).not.toHaveProperty('gameId');
      expect(res.body).toMatchObject({ username: 'priv_owner', gameIdVerified: false });
      expectNoId(res.text, RAW);
    }
  });

  it('the owner reads and edits the ID privately; the public page still hides old and new', async () => {
    const owner = await player(h, 'priv_editor', { gameId: RAW });
    const mine = await get('/me/player-profile', owner);
    expect(mine.status).toBe(200);
    expect(mine.body.gameId).toBe(RAW);

    const edit = await h.http
      .patch(`${API}/me/player-profile`)
      .set('Cookie', owner.cookie)
      .send({ gameId: NEW_RAW });
    expect(edit.status, edit.text).toBe(200);
    expect(edit.body.gameId).toBe(NEW_RAW);
    expect((await get('/me/player-profile', owner)).body.gameId).toBe(NEW_RAW);

    const pub = await get('/players/priv_editor');
    expectNoId(pub.text, RAW);
    expectNoId(pub.text, NEW_RAW);

    // Identity history is kept: the old identity row stays, the new one is current.
    expect((await get('/me/game-id', owner)).body.identity.gameId).toBe(NEW_RAW);
    const [u] = await h.db.select().from(users).where(eq(users.username, 'priv_editor'));
    const rows = await h.db
      .select({ gameId: gameIdentities.gameId })
      .from(gameIdentities)
      .where(eq(gameIdentities.userId, u!.id))
      .orderBy(asc(gameIdentities.createdAt));
    expect(rows.map((r) => r.gameId)).toEqual([RAW, NEW_RAW]);
  });

  it('anything another account sends to the profile is the public shape only', async () => {
    const owner = await player(h, 'priv_create');
    const created = await h.http.get(`${API}/me/player-profile`).set('Cookie', owner.cookie);
    expect(Object.keys(created.body)).toContain('gameId'); // owner's own route
    const pub = await get('/players/priv_create');
    expect(Object.keys(pub.body).sort()).toEqual(
      [
        'avatarUrl',
        'bio',
        'clan',
        'countryCode',
        'createdAt',
        'displayName',
        'gameIdVerified',
        'id',
        'username',
      ].sort(),
    );
  });
});

describe('clan pages and the roster', () => {
  it('never carry a member’s Game ID', async () => {
    const reviewer = await admin(h);
    const leader = await player(h, 'priv_lead', { gameId: RAW });
    const tag = await approvedClan(h, leader, reviewer, { tag: 'PRIV' });
    const other = await player(h, 'priv_viewer');
    for (const viewer of [undefined, other, leader]) {
      const clan = await get(`/clans/${tag}`, viewer);
      expect(clan.status).toBe(200);
      expectNoId(clan.text, RAW);
      const list = await get('/clans', viewer);
      expectNoId(list.text, RAW);
    }
    expect((await get('/players/priv_lead')).body.clan).toMatchObject({
      tag: 'PRIV',
      role: 'leader',
    });
  });
});

describe('reviewers keep the ID inside their scope', () => {
  it('a scoped reviewer sees it in the verification queue; a player gets 403 there', async () => {
    const owner = await player(h, 'priv_verify', { gameId: RAW });
    const other = await player(h, 'priv_nosy');
    const m = await moderator(h);
    expect(
      (
        await h.http
          .post(`${API}/me/game-id/verification`)
          .set('Cookie', owner.cookie)
          .send({ method: 'recording' })
      ).status,
    ).toBe(204);
    const file = await h.http
      .post(`${API}/media/images?kind=verification_evidence`)
      .set('Cookie', owner.cookie)
      .attach('file', await pngBuffer(390, 844), {
        filename: 'shot.png',
        contentType: 'image/png',
      });
    expect(file.status).toBe(201);
    expect(
      (
        await h.http
          .post(`${API}/me/game-id/verification/submit`)
          .set('Cookie', owner.cookie)
          .send({
            evidenceMediaIds: [file.body.id],
            recordingUrl: 'https://videos.example.com/u/a',
          })
      ).status,
    ).toBe(204);

    const q = await h.http.get(`${API}/admin/game-id/queue`).set('Cookie', m.cookie);
    expect(q.status).toBe(200);
    expect(
      q.body.verifications.find((v: { username: string }) => v.username === 'priv_verify'),
    ).toMatchObject({
      gameId: RAW,
    });
    expect(
      (await h.http.get(`${API}/admin/game-id/queue`).set('Cookie', other.cookie)).status,
    ).toBe(403);
    // While the request is pending, the public page still shows the status only.
    const pub = await get('/players/priv_verify');
    expect(pub.body.gameIdVerified).toBe(false);
    expectNoId(pub.text, RAW);
  });
});
