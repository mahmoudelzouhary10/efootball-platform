import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { API } from './fixtures';
import { createHarness, Harness, sessionCookie, tokenFromMail } from './harness';

/**
 * S24: secrets never reach the logs. Runs real flows with LOG_LEVEL=debug, captures every
 * line the app writes, and searches the output for each secret value used.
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

describe('structured logging', () => {
  it('writes JSON lines with a request id, and echoes the id to the client', async () => {
    const res = await h.http.get(`${API}/auth/me`).set('X-Request-Id', 'test-request-0001');
    expect(res.headers['x-request-id']).toBe('test-request-0001');
    const lines = h
      .logs()
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as Record<string, any>);
    expect(lines.some((l) => l.req?.id === 'test-request-0001')).toBe(true);
  });

  it('replaces an incoming request id that does not look like one', async () => {
    const res = await h.http
      .get(`${API}/auth/me`)
      .set('X-Request-Id', 'bad id with spaces <script>');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('S24 — no secrets in logs', () => {
  it('logs none of the passwords, cookies or tokens used in auth flows', async () => {
    const secrets: string[] = [];
    const email = 'logcheck@example.com';
    const password = 'first secret passphrase';
    const newPassword = 'second secret passphrase';
    secrets.push(password, newPassword);

    const reg = await h.http
      .post(`${API}/auth/register`)
      .send({ email, username: 'log_check', password });
    expect(reg.status).toBe(201);
    const cookie = sessionCookie(reg)!;
    secrets.push(cookie.split('=')[1]!);

    const verifyToken = await tokenFromMail(h, email);
    secrets.push(verifyToken);
    await h.http.post(`${API}/auth/verify-email`).send({ token: verifyToken });

    // A failed login with a wrong password, and a successful one.
    await h.http
      .post(`${API}/auth/login`)
      .send({ identifier: 'log_check', password: 'wrong passphrase here' });
    secrets.push('wrong passphrase here');
    await h.http.post(`${API}/auth/login`).send({ identifier: 'log_check', password });

    await h.http.post(`${API}/auth/password-reset/request`).send({ email });
    const resetToken = await tokenFromMail(h, email, '/reset-password');
    secrets.push(resetToken);
    await h.http
      .post(`${API}/auth/password-reset/confirm`)
      .send({ token: resetToken, password: newPassword });

    // A malformed body that the validator rejects still must not echo the password.
    await h.http.post(`${API}/auth/login`).send({ identifier: '', password: 'leaky-password-1' });
    secrets.push('leaky-password-1');

    const logs = h.logs();
    expect(logs.length).toBeGreaterThan(0);
    for (const secret of secrets) expect(logs).not.toContain(secret);
  });
});
