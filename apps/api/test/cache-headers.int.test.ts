import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { API, player, upload } from './fixtures';
import { createHarness, Harness } from './harness';

/** P02-03: browsers, proxies and the service worker may store nothing the API returns. */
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

describe('Cache-Control on API responses', () => {
  it('is no-store for authenticated, public and error responses', async () => {
    const p = await player(h, 'cache_check');
    const responses = [
      await h.http.get(`${API}/auth/me`).set('Cookie', p.cookie),
      await h.http.get(`${API}/me/game-id`).set('Cookie', p.cookie),
      await h.http.get(`${API}/clans`),
      await h.http.get(`${API}/auth/me`),
      await h.http.post(`${API}/auth/login`).send({ identifier: 'x', password: 'wrong password' }),
    ];
    responses.forEach((res, i) =>
      expect(res.headers['cache-control'], `response ${i}`).toBe('no-store'),
    );
  });

  it('lets public media say it is cacheable, and nothing else', async () => {
    const p = await player(h, 'media_owner');
    const id = await upload(h, p, 'avatar');
    const res = await h.http.get(`${API}/media/${id}`);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });
});
