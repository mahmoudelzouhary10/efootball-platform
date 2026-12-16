import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SESSION_IDLE_TTL_MS } from '../src/modules/identity/identity.constants';
import { API, PASSWORD, verifiedUser } from './fixtures';
import { createHarness, Harness, sessionCookie } from './harness';

let h: Harness;
const PHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

async function signIn(username: string, ua: string): Promise<string> {
  const res = await h.http
    .post(`${API}/auth/login`)
    .set('User-Agent', ua)
    .set('X-Forwarded-For', '198.51.100.23')
    .send({ identifier: username, password: PASSWORD });
  return sessionCookie(res)!;
}
const list = (cookie: string) => h.http.get(`${API}/auth/sessions`).set('Cookie', cookie);

describe('session management', () => {
  it('lists live sessions with a device name and a coarse network hint, never the full IP', async () => {
    const actor = await verifiedUser(h, 'many_devices');
    await signIn('many_devices', PHONE);
    const res = await list(actor.cookie);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    const phone = res.body.items.find((s: { device: string }) => s.device === 'Safari on iOS');
    expect(phone).toBeDefined();
    expect(res.body.items.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toMatch(/198\.51\.100\.23/);
    expect(JSON.stringify(res.body)).not.toMatch(/token/i);
  });

  it('revokes one session at once; the others keep working', async () => {
    const actor = await verifiedUser(h, 'many_devices');
    const phone = await signIn('many_devices', PHONE);
    const items = (await list(actor.cookie)).body.items as { id: string; current: boolean }[];
    const other = items.find((s) => !s.current)!;
    expect(
      (await h.http.post(`${API}/auth/sessions/${other.id}/revoke`).set('Cookie', actor.cookie))
        .status,
    ).toBe(204);
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', phone)).status).toBe(401);
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', actor.cookie)).status).toBe(200);
    expect((await list(actor.cookie)).body.items).toHaveLength(1);
  });

  it("cannot revoke someone else's session (404, nothing changes)", async () => {
    const a = await verifiedUser(h, 'user_a');
    const b = await verifiedUser(h, 'user_b');
    const bSession = (await list(b.cookie)).body.items[0].id;
    const res = await h.http
      .post(`${API}/auth/sessions/${bSession}/revoke`)
      .set('Cookie', a.cookie);
    expect(res.status).toBe(404);
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', b.cookie)).status).toBe(200);
    expect(
      (await h.http.post(`${API}/auth/sessions/not-a-uuid/revoke`).set('Cookie', a.cookie)).status,
    ).toBe(404);
  });

  it('expired sessions are not listed', async () => {
    const actor = await verifiedUser(h, 'many_devices');
    const phone = await signIn('many_devices', PHONE);
    h.clock.advance(SESSION_IDLE_TTL_MS - 60_000);
    await h.http.get(`${API}/auth/me`).set('Cookie', phone); // keeps the phone alive
    h.clock.advance(2 * 60_000);
    const res = await list(phone);
    expect(res.body.items).toHaveLength(1);
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', actor.cookie)).status).toBe(401);
  });
});
