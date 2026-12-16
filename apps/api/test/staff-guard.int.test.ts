import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RoleService } from '../src/modules/access/role.service';
import { STEP_UP_TTL_MS } from '../src/modules/identity/identity.constants';
import { API, enableMfa, moderator, nextTotp, owner, PASSWORD, verifiedUser } from './fixtures';
import { createHarness, Harness, sessionCookie } from './harness';

/** Staff tools need MFA on the account, an MFA session, and a fresh code for sensitive actions. */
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

const overview = (cookie: string) => h.http.get(`${API}/admin/overview`).set('Cookie', cookie);

describe('MFA for staff', () => {
  it('a staff account without MFA is asked to set it up, and can then use the tools', async () => {
    const actor = await verifiedUser(h, 'new_admin');
    await h.app.get(RoleService).grant('new_admin', 'admin', null);
    const before = await overview(actor.cookie);
    expect(before.status).toBe(403);
    expect(before.body.code).toBe('MFA_ENROLLMENT_REQUIRED');
    // Ordinary player features keep working meanwhile.
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', actor.cookie)).status).toBe(200);

    await enableMfa(h, actor);
    expect((await overview(actor.cookie)).status).toBe(200);
  });

  it('a session opened with the password alone is not enough once MFA is on', async () => {
    const staffer = await moderator(h, 'a_reviewer');
    // Simulate an older session: created before MFA (the fixture's session is upgraded).
    const passwordOnly = await h.http
      .post(`${API}/auth/login`)
      .send({ identifier: 'a_reviewer', password: PASSWORD });
    expect(passwordOnly.body.mfaRequired).toBe(true); // no session without the code
    expect(sessionCookie(passwordOnly)).toBeUndefined();
    expect((await overview(staffer.cookie)).status).toBe(200);
  });

  it('a session from before MFA was reset and set up again no longer counts', async () => {
    const staffer = await moderator(h, 'a_reviewer'); // session A, verified under enrolment 1
    // Factors removed (as by a reset), then set up again from a new session B.
    await h.db.execute(sql`DELETE FROM mfa_recovery_codes`);
    await h.db.execute(sql`DELETE FROM user_mfa`);
    const b = sessionCookie(
      await h.http.post(`${API}/auth/login`).send({ identifier: 'a_reviewer', password: PASSWORD }),
    )!;
    h.clock.advance(60_000);
    await enableMfa(h, { username: 'a_reviewer', cookie: b });

    // First line: setting up MFA again signed session A out.
    expect((await overview(staffer.cookie)).status).toBe(401);
    expect((await overview(b)).status).toBe(200);

    // Second line (defence in depth): even if session A were still live, its verification
    // belongs to the old enrolment and does not count.
    await h.db.execute(sql`UPDATE sessions SET revoked_at = NULL`);
    const res = await overview(staffer.cookie);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('MFA_SESSION_REQUIRED');
  });

  it('players never see the MFA hint for staff routes: they get a plain 403', async () => {
    const player = await verifiedUser(h, 'a_player');
    const res = await overview(player.cookie);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });
});

describe('step-up', () => {
  it('sensitive actions need a code from the last few minutes', async () => {
    const o = await owner(h, 'the_owner');
    await moderator(h, 'a_reviewer');
    h.clock.advance(STEP_UP_TTL_MS + 1000); // the code from sign-in is now too old

    const revoke = () =>
      h.http
        .post(`${API}/admin/staff/a_reviewer/roles/moderator/revoke`)
        .set('Cookie', o.cookie)
        .send({ reason: 'Testing step-up on revocation' });
    const stale = await revoke();
    expect(stale.status).toBe(403);
    expect(stale.body.code).toBe('STEP_UP_REQUIRED');

    const up = await h.http
      .post(`${API}/auth/step-up`)
      .set('Cookie', o.cookie)
      .send({ code: nextTotp(h, o.secret) });
    expect(up.status).toBe(204);
    expect((await revoke()).status).toBe(204);
  });

  it('a wrong step-up code does not authorize anything', async () => {
    const o = await owner(h, 'the_owner');
    h.clock.advance(STEP_UP_TTL_MS + 1000);
    const up = await h.http
      .post(`${API}/auth/step-up`)
      .set('Cookie', o.cookie)
      .send({ code: '000000' });
    expect(up.body.code).toBe('MFA_CODE_INVALID');
    const res = await h.http.post(`${API}/auth/mfa/recovery-codes`).set('Cookie', o.cookie);
    expect(res.body.code).toBe('STEP_UP_REQUIRED');
  });

  it('the owner rotates the emergency token with a fresh code; admins cannot', async () => {
    const o = await owner(h, 'the_owner');
    const res = await h.http.post(`${API}/admin/owner/emergency-token`).set('Cookie', o.cookie);
    expect(res.status).toBe(200);
    expect(res.body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const { admin } = await import('./fixtures');
    const a = await admin(h, 'an_admin');
    expect(
      (await h.http.post(`${API}/admin/owner/emergency-token`).set('Cookie', a.cookie)).status,
    ).toBe(403);
  });
});
