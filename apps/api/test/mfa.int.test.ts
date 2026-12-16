import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLogs, mfaRecoveryCodes, sessions, userMfa, users } from '../src/db/schema';
import {
  API,
  enableMfa,
  nextTotp,
  owner,
  PASSWORD,
  signInWithCode,
  moderator,
  totpAt,
  verifiedUser,
} from './fixtures';
import { createHarness, Harness, sessionCookie } from './harness';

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

const login = (identifier: string, password = PASSWORD) =>
  h.http.post(`${API}/auth/login`).send({ identifier, password });
const loginMfa = (challengeToken: string, code: string) =>
  h.http.post(`${API}/auth/login/mfa`).send({ challengeToken, code });

async function userId(username: string): Promise<string> {
  const [u] = await h.db.select().from(users).where(eq(users.username, username));
  return u!.id;
}

describe('enrolment', () => {
  it('stores the secret encrypted, confirms with a first code, and issues 10 hashed recovery codes', async () => {
    const actor = await verifiedUser(h, 'mfa_user');
    const enroll = await h.http.post(`${API}/auth/mfa/enroll`).set('Cookie', actor.cookie);
    expect(enroll.status).toBe(200);
    expect(enroll.body.otpauthUri).toMatch(/^otpauth:\/\/totp\/eFootball%20Platform:mfa_user\?/);
    const secret = enroll.body.secret as string;

    const [row] = await h.db
      .select()
      .from(userMfa)
      .where(eq(userMfa.userId, await userId('mfa_user')));
    expect(row!.secretCiphertext).toMatch(/^v1:/);
    expect(row!.secretCiphertext).not.toContain(secret);
    expect(row!.confirmedAt).toBeNull();

    const status = await h.http.get(`${API}/auth/mfa`).set('Cookie', actor.cookie);
    expect(status.body).toMatchObject({ enabled: false, pendingEnrollment: true });

    const wrong = await h.http
      .post(`${API}/auth/mfa/enroll/confirm`)
      .set('Cookie', actor.cookie)
      .send({ code: '000000' });
    expect(wrong.body.code).toBe('MFA_CODE_INVALID');

    const ok = await h.http
      .post(`${API}/auth/mfa/enroll/confirm`)
      .set('Cookie', actor.cookie)
      .send({ code: totpAt(h, secret) });
    expect(ok.status).toBe(200);
    const codes = ok.body.recoveryCodes as string[];
    expect(codes).toHaveLength(10);

    const stored = await h.db.select().from(mfaRecoveryCodes);
    expect(stored).toHaveLength(10);
    for (const c of codes) expect(JSON.stringify(stored)).not.toContain(c.replace('-', ''));

    const after = await h.http.get(`${API}/auth/mfa`).set('Cookie', actor.cookie);
    expect(after.body).toMatchObject({
      enabled: true,
      recoveryCodesRemaining: 10,
      required: false,
    });
    const me = await h.http.get(`${API}/auth/me`).set('Cookie', actor.cookie);
    expect(me.body.mfaEnabled).toBe(true);
  });

  it('signs out every other session, keeps this one, audits it and emails the user', async () => {
    const actor = await verifiedUser(h, 'mfa_user');
    const other = sessionCookie(await login('mfa_user'))!;
    await enableMfa(h, actor);
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', actor.cookie)).status).toBe(200);
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', other)).status).toBe(401);
    const [entry] = await h.db.select().from(auditLogs).where(eq(auditLogs.action, 'mfa.enabled'));
    expect(entry).toBeDefined();
    await h.drainJobs();
    expect(h.mailer.lastTo('mfa_user@example.com')?.subject).toBe(
      'Security: two-step verification turned on',
    );
  });

  it('refuses to start again once enabled', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const res = await h.http.post(`${API}/auth/mfa/enroll`).set('Cookie', actor.cookie);
    expect(res.body.code).toBe('MFA_ALREADY_ENABLED');
  });

  it('requires a signed-in user', async () => {
    expect((await h.http.post(`${API}/auth/mfa/enroll`)).status).toBe(401);
  });
});

describe('sign-in with a code', () => {
  it('a correct password gives a challenge, not a session; the code opens the session', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const first = await login('mfa_user');
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ mfaRequired: true });
    expect(first.headers['set-cookie']).toBeUndefined();

    const second = await loginMfa(first.body.challengeToken, nextTotp(h, actor.secret));
    expect(second.status).toBe(200);
    expect(second.body.username).toBe('mfa_user');
    expect(sessionCookie(second)).toBeDefined();
    const live = await h.db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, await userId('mfa_user')));
    expect(live.some((row) => row.mfaVerifiedAt !== null)).toBe(true);
  });

  it('a wrong password never reveals that MFA is on', async () => {
    await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const res = await login('mfa_user', 'not the right passphrase');
    expect(res.status).toBe(401);
    expect(res.body).not.toHaveProperty('mfaRequired');
  });

  it('rejects a replayed code, even with a new challenge', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const code = nextTotp(h, actor.secret);
    expect((await loginMfa((await login('mfa_user')).body.challengeToken, code)).status).toBe(200);
    const replay = await loginMfa((await login('mfa_user')).body.challengeToken, code);
    expect(replay.status).toBe(400);
    expect(replay.body.code).toBe('MFA_CODE_INVALID');
  });

  it('a new sign-in challenge cancels the previous one', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const first = (await login('mfa_user')).body.challengeToken;
    const second = (await login('mfa_user')).body.challengeToken;
    expect((await loginMfa(first, nextTotp(h, actor.secret))).status).toBe(401);
    expect((await loginMfa(second, nextTotp(h, actor.secret))).status).toBe(200);
  });

  it('two sessions using the same code at the same moment: only one wins', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const a = await signInWithCode(h, 'mfa_user', nextTotp(h, actor.secret));
    const b = await signInWithCode(h, 'mfa_user', nextTotp(h, actor.secret));
    const code = nextTotp(h, actor.secret);
    const results = await Promise.all(
      [a, b].map((cookie) =>
        h.http.post(`${API}/auth/step-up`).set('Cookie', cookie).send({ code }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([204, 400]);
  });

  it('accepts one step of clock drift, not two', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    h.clock.advance(60_000);
    const behind = totpAt(h, actor.secret);
    h.clock.advance(30_000); // the phone is one step behind
    expect((await loginMfa((await login('mfa_user')).body.challengeToken, behind)).status).toBe(
      200,
    );

    h.clock.advance(60_000);
    const old = totpAt(h, actor.secret);
    h.clock.advance(60_000); // two steps behind
    expect((await loginMfa((await login('mfa_user')).body.challengeToken, old)).status).toBe(400);
  });

  it('a challenge expires after 5 minutes and works only once', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const { challengeToken } = (await login('mfa_user')).body;
    h.clock.advance(5 * 60_000 + 1000);
    const expired = await loginMfa(challengeToken, totpAt(h, actor.secret));
    expect(expired.status).toBe(401);
    expect(expired.body.code).toBe('TOKEN_INVALID');

    const fresh = (await login('mfa_user')).body.challengeToken;
    expect((await loginMfa(fresh, nextTotp(h, actor.secret))).status).toBe(200);
    expect((await loginMfa(fresh, nextTotp(h, actor.secret))).status).toBe(401);
  });

  it('locks a challenge after 5 wrong codes, even if the 6th is right', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const { challengeToken } = (await login('mfa_user')).body;
    for (let i = 0; i < 5; i++) {
      expect((await loginMfa(challengeToken, '123456')).status).toBe(400);
    }
    const locked = await loginMfa(challengeToken, nextTotp(h, actor.secret));
    expect(locked.status).toBe(429);
  });

  it('rate limits code attempts per account across challenges', async () => {
    await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const statuses: number[] = [];
    for (let i = 0; i < 9; i++) {
      const { challengeToken } = (await login('mfa_user')).body;
      statuses.push((await loginMfa(challengeToken, '654321')).status);
    }
    expect(statuses.slice(0, 8).every((s) => s === 400)).toBe(true);
    expect(statuses[8]).toBe(429);
  });
});

describe('recovery codes', () => {
  it('each code works once, in place of the authenticator', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const code = actor.recoveryCodes[0]!;
    expect((await loginMfa((await login('mfa_user')).body.challengeToken, code)).status).toBe(200);
    expect((await loginMfa((await login('mfa_user')).body.challengeToken, code)).status).toBe(400);
    // Lower case and without the dash, as people type it.
    const typed = actor.recoveryCodes[1]!.replace('-', '').toLowerCase();
    expect((await loginMfa((await login('mfa_user')).body.challengeToken, typed)).status).toBe(200);
    const status = await h.http.get(`${API}/auth/mfa`).set('Cookie', actor.cookie);
    expect(status.body.recoveryCodesRemaining).toBe(8);
  });

  it('regenerating replaces every old code', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const res = await h.http.post(`${API}/auth/mfa/recovery-codes`).set('Cookie', actor.cookie);
    expect(res.status).toBe(200);
    const fresh = res.body.recoveryCodes as string[];
    expect(fresh).toHaveLength(10);
    expect(fresh).not.toContain(actor.recoveryCodes[0]);
    const old = await loginMfa(
      (await login('mfa_user')).body.challengeToken,
      actor.recoveryCodes[0]!,
    );
    expect(old.status).toBe(400);
    expect((await loginMfa((await login('mfa_user')).body.challengeToken, fresh[0]!)).status).toBe(
      200,
    );
  });
});

describe('step-up and turning MFA off', () => {
  it('a fresh code marks the session for sensitive actions', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    h.clock.advance(10 * 60_000);
    const res = await h.http
      .post(`${API}/auth/step-up`)
      .set('Cookie', actor.cookie)
      .send({ code: totpAt(h, actor.secret) });
    expect(res.status).toBe(204);
    const [s] = await h.db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, await userId('mfa_user')));
    expect(s!.stepUpAt!.getTime()).toBe(h.clock.now().getTime());
  });

  it('step-up without MFA asks for enrolment', async () => {
    const actor = await verifiedUser(h, 'plain_user');
    const res = await h.http
      .post(`${API}/auth/step-up`)
      .set('Cookie', actor.cookie)
      .send({ code: '123456' });
    expect(res.body.code).toBe('MFA_ENROLLMENT_REQUIRED');
  });

  it('a player can turn it off with a code; sign-in then needs only the password', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const res = await h.http
      .post(`${API}/auth/mfa/disable`)
      .set('Cookie', actor.cookie)
      .send({ code: nextTotp(h, actor.secret) });
    expect(res.status).toBe(204);
    const again = await login('mfa_user');
    expect(again.body.username).toBe('mfa_user');
    expect(await h.db.select().from(mfaRecoveryCodes)).toHaveLength(0);
  });

  it('staff cannot turn it off', async () => {
    const actor = await enableMfa(h, await moderator(h, 'a_reviewer'));
    const res = await h.http
      .post(`${API}/auth/mfa/disable`)
      .set('Cookie', actor.cookie)
      .send({ code: nextTotp(h, actor.secret) });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('MFA_REQUIRED_FOR_ROLE');
  });
});

describe('owner notifications for staff sign-ins', () => {
  it('emails the owner when staff sign in from a new device, not on a known one', async () => {
    await owner(h, 'the_owner');
    const reviewer = await enableMfa(h, await moderator(h, 'a_reviewer'));
    await h.drainJobs();
    h.mailer.clear();

    const ua =
      'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
    await signInWithCode(h, 'a_reviewer', nextTotp(h, reviewer.secret), ua);
    await h.drainJobs();
    const notice = h.mailer.lastTo('the_owner@example.com');
    expect(notice?.subject).toBe('Security: staff sign-in from a new device: a_reviewer');
    expect(notice?.text).toContain('Chrome on Android');

    h.mailer.clear();
    await signInWithCode(h, 'a_reviewer', nextTotp(h, reviewer.secret), ua);
    await h.drainJobs();
    expect(h.mailer.lastTo('the_owner@example.com')).toBeUndefined();
  });
});

describe('no MFA secrets in logs', () => {
  it('logs neither the secret, the codes, the recovery codes nor the challenge', async () => {
    const actor = await enableMfa(h, await verifiedUser(h, 'mfa_user'));
    const first = await login('mfa_user');
    const code = nextTotp(h, actor.secret);
    await loginMfa(first.body.challengeToken, code);
    await loginMfa((await login('mfa_user')).body.challengeToken, actor.recoveryCodes[0]!);
    const logs = h.logs();
    for (const secret of [actor.secret, code, first.body.challengeToken, ...actor.recoveryCodes]) {
      expect(logs).not.toContain(secret);
    }
  });
});
