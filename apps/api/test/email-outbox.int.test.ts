import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { emailDeliveries } from '../src/db/schema';
import { EmailWorker } from '../src/modules/identity/email.worker';
import { API } from './fixtures';
import { createHarness, Harness, tokenFromMail, validUser } from './harness';

/** Email is sent by a background job that commits with the change that caused it. */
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

async function emailJobs(): Promise<
  { id: string; state: string; data: Record<string, unknown> }[]
> {
  const res = await h.db.execute<{ id: string; state: string; data: Record<string, unknown> }>(
    sql`SELECT id, state, data FROM pgboss.job WHERE name = 'email.send' ORDER BY created_on`,
  );
  return res.rows;
}

describe('email outbox', () => {
  it('queues the verification email with the account; the request does not wait for SMTP', async () => {
    const res = await h.http.post(`${API}/auth/register`).send(validUser);
    expect(res.status).toBe(201);
    expect(h.mailer.sent).toHaveLength(0);
    const jobs = await emailJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.data).toEqual({ kind: 'email_verification', userId: res.body.id });

    await h.drainJobs();
    expect(h.mailer.lastTo(validUser.email)?.text).toContain('/verify-email?token=');
  });

  it('never stores a token in the job payload', async () => {
    await h.http.post(`${API}/auth/register`).send(validUser);
    await h.http.post(`${API}/auth/password-reset/request`).send({ email: validUser.email });
    const token = await tokenFromMail(h, validUser.email, '/reset-password');
    const stored = JSON.stringify(await emailJobs());
    expect(stored).not.toContain(token);
    expect(stored).not.toMatch(/token/i);
  });

  it('a registration that fails sends nothing (the job rolls back with it)', async () => {
    await h.http.post(`${API}/auth/register`).send(validUser);
    const dup = await h.http
      .post(`${API}/auth/register`)
      .send({ ...validUser, email: 'other@example.com' });
    expect(dup.status).toBe(409);
    expect(await emailJobs()).toHaveLength(1);
  });

  it('keeps the account when SMTP is down, and delivers once SMTP is back', async () => {
    h.mailer.failNext(2);
    const res = await h.http.post(`${API}/auth/register`).send(validUser);
    expect(res.status).toBe(201);

    await h.drainJobs(); // first attempt fails; the job waits for its retry delay
    expect(h.mailer.sent).toHaveLength(0);
    const [job] = await emailJobs();
    expect(job!.state).toBe('retry');

    // Make the retry due now and run it (twice: the second simulated failure, then success).
    for (let i = 0; i < 2; i++) {
      await h.db.execute(
        sql`UPDATE pgboss.job SET start_after = now() WHERE name = 'email.send' AND state = 'retry'`,
      );
      await h.drainJobs();
    }
    expect(h.mailer.sent).toHaveLength(1);
    const [done] = await emailJobs();
    expect(done!.state).toBe('completed');
  });

  it('a duplicated delivery of the same job sends one email', async () => {
    await h.http.post(`${API}/auth/register`).send(validUser);
    const [job] = await emailJobs();
    const worker = h.app.get(EmailWorker);
    await worker.handle(job!.data as never, { id: job!.id, retryCount: 0 });
    await worker.handle(job!.data as never, { id: job!.id, retryCount: 1 });
    expect(h.mailer.sent).toHaveLength(1);
    expect(h.mailer.sent[0]!.messageId).toBe(`<${job!.id}@efp.mail>`);
    const rows = await h.db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.jobId, job!.id));
    expect(rows).toHaveLength(1);
  });

  it('a retried reset email leaves exactly one working link', async () => {
    await h.http.post(`${API}/auth/register`).send(validUser);
    await h.drainJobs();
    h.mailer.clear();
    await h.http.post(`${API}/auth/password-reset/request`).send({ email: validUser.email });
    const [, resetJob] = await emailJobs();
    const worker = h.app.get(EmailWorker);
    // Two attempts with different job ids (as if the first one's delivery record was lost).
    await worker.handle(resetJob!.data as never, { id: `${resetJob!.id}-a`, retryCount: 0 });
    const first = /token=([\w-]+)/.exec(h.mailer.sent[0]!.text)![1]!;
    await worker.handle(resetJob!.data as never, { id: `${resetJob!.id}-b`, retryCount: 1 });
    const second = /token=([\w-]+)/.exec(h.mailer.sent[1]!.text)![1]!;

    const old = await h.http
      .post(`${API}/auth/password-reset/confirm`)
      .send({ token: first, password: 'a new passphrase here' });
    expect(old.body.code).toBe('TOKEN_INVALID');
    const ok = await h.http
      .post(`${API}/auth/password-reset/confirm`)
      .send({ token: second, password: 'a new passphrase here' });
    expect(ok.status).toBe(204);
  });

  it('does not send a verification email to an account verified in the meantime', async () => {
    await h.http.post(`${API}/auth/register`).send(validUser);
    const token = await tokenFromMail(h, validUser.email);
    await h.http.post(`${API}/auth/verify-email`).send({ token });
    h.mailer.clear();
    const [job] = await emailJobs();
    await h.app.get(EmailWorker).handle(job!.data as never, { id: 'late-retry', retryCount: 1 });
    expect(h.mailer.sent).toHaveLength(0);
  });

  it('sends English-only emails', async () => {
    await h.http.post(`${API}/auth/register`).send(validUser);
    await h.drainJobs();
    const msg = h.mailer.lastTo(validUser.email)!;
    expect(msg.subject).toBe('Verify your email');
    expect(msg.text + msg.subject).not.toMatch(/[؀-ۿ]/);
  });
});
