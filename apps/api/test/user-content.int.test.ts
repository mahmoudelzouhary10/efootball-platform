import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { admin, API, approvedClan, player } from './fixtures';
import { createHarness, Harness } from './harness';

/**
 * O-101: the interface is English-only, but user content may be in any language.
 * "English-only does not mean ASCII-only."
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

describe('user content in any language', () => {
  it('keeps Arabic, mixed-direction and emoji display names exactly as written', async () => {
    for (const [username, displayName] of [
      ['arabic_name', 'محمود الزهيري'],
      ['mixed_name', 'Mo صلاح 11'],
      ['emoji_name', 'Ace ⚽ نجم'],
      ['accented', 'José Müller'],
    ]) {
      const actor = await player(h, username!, { displayName });
      const res = await h.http.get(`${API}/players/${username}`).set('Cookie', actor.cookie);
      expect(res.status).toBe(200);
      expect(res.body.displayName).toBe(displayName);
    }
  });

  it('refuses invisible direction controls that could spoof a name', async () => {
    const actor = await player(h, 'spoof_try');
    for (const bad of ['‮evil', 'admin‏', 'a⁦b⁩']) {
      const res = await h.http
        .patch(`${API}/me/player-profile`)
        .set('Cookie', actor.cookie)
        .send({ displayName: bad });
      expect(res.status, JSON.stringify(bad)).toBe(400);
    }
  });

  it('stores Arabic clan names and finds them by an Arabic search', async () => {
    const reviewer = await admin(h, 'site_admin');
    const leader = await player(h, 'clan_leader');
    const tag = await approvedClan(h, leader, reviewer, { name: 'نسور القاهرة' });
    const other = await player(h, 'other_leader');
    await approvedClan(h, other, reviewer, { name: 'Desert Falcons' });

    const byArabic = await h.http.get(`${API}/clans?q=${encodeURIComponent('القاهرة')}`);
    expect(byArabic.status).toBe(200);
    expect(byArabic.body.items.map((c: { tag: string }) => c.tag)).toEqual([tag]);
    expect(byArabic.body.items[0].name).toBe('نسور القاهرة');

    const byLatin = await h.http.get(`${API}/clans?q=falcons`);
    expect(byLatin.body.items.map((c: { name: string }) => c.name)).toEqual(['Desert Falcons']);
  });
});
