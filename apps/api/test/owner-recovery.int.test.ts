import { desc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLogs, ownerRecoveryTokens, userMfa, users } from '../src/db/schema';
import { OwnerRecoveryService } from '../src/modules/governance/owner-recovery.service';
import {
  admin,
  API,
  enableMfa,
  nextTotp,
  PASSWORD,
  signInWithCode,
  verifiedUser,
} from './fixtures';
import { createHarness, Harness, sessionCookie } from './harness';

let h: Harness;
let recovery: OwnerRecoveryService;

beforeAll(async () => {
  h = await createHarness();
  recovery = h.app.get(OwnerRecoveryService);
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

/** An owner with MFA on and a live session, as after normal setup. */
async function setUpOwner() {
  const actor = await verifiedUser(h, 'the_owner');
  const { token } = await recovery.bootstrap('the_owner');
  const withMfa = await enableMfa(h, actor);
  return { ...withMfa, recoveryToken: token };
}

async function lastAudit(action: string) {
  const [row] = await h.db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.action, action))
    .orderBy(desc(auditLogs.seq))
    .limit(1);
  return row;
}

const login = (password = PASSWORD) =>
  h.http.post(`${API}/auth/login`).send({ identifier: 'the_owner', password });

describe('bootstrap', () => {
  it('creates the owner and one sealed token (only its hash is stored)', async () => {
    await verifiedUser(h, 'the_owner');
    const { token } = await recovery.bootstrap('the_owner');
    expect(token.length).toBeGreaterThanOrEqual(40);
    const rows = await h.db.select().from(ownerRecoveryTokens);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.tokenHash).not.toBe(token);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('is atomic: a failed bootstrap leaves neither an owner nor a token', async () => {
    await verifiedUser(h, 'the_owner');
    await recovery.bootstrap('the_owner');
    await verifiedUser(h, 'second');
    await expect(recovery.bootstrap('second')).rejects.toThrow(/only one/);
    expect(await h.db.select().from(ownerRecoveryTokens)).toHaveLength(1);
  });
});

describe('successful recovery', () => {
  it('resets MFA, signs out everywhere, issues a new token, audits and emails', async () => {
    const o = await setUpOwner();
    await h.drainJobs();
    h.mailer.clear();

    const result = await recovery.recover('the_owner', o.recoveryToken);
    expect(result.newToken).not.toBe(o.recoveryToken);

    expect((await h.http.get(`${API}/auth/me`).set('Cookie', o.cookie)).status).toBe(401);
    expect(await h.db.select().from(userMfa)).toHaveLength(0);
    // The password alone signs in now; the owner then sets up MFA again.
    const res = await login();
    expect(res.body.username).toBe('the_owner');

    expect((await lastAudit('owner.recovered'))!.metadata).toEqual({
      source: 'cli',
      passwordChanged: false,
    });
    await h.drainJobs();
    expect(h.mailer.lastTo('the_owner@example.com')?.subject).toBe(
      'Security: emergency owner recovery was used',
    );
  });

  it('can set a new password; the old one stops working', async () => {
    const o = await setUpOwner();
    await recovery.recover('the_owner', o.recoveryToken, 'a completely new passphrase');
    expect((await login()).status).toBe(401);
    expect((await login('a completely new passphrase')).status).toBe(200);
  });

  it('each token works once; the replacement works next time', async () => {
    const o = await setUpOwner();
    const first = await recovery.recover('the_owner', o.recoveryToken);
    await expect(recovery.recover('the_owner', o.recoveryToken)).rejects.toThrow(/refused/);
    await expect(recovery.recover('the_owner', first.newToken)).resolves.toBeDefined();
  });
});

describe('malicious or mistaken recovery attempts change nothing', () => {
  async function expectUnchanged(o: Awaited<ReturnType<typeof setUpOwner>>) {
    const [owner] = await h.db.select().from(users).where(eq(users.username, 'the_owner'));
    expect(await h.db.select().from(userMfa).where(eq(userMfa.userId, owner!.id))).toHaveLength(1);
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', o.cookie)).status).toBe(200);
  }

  it('a wrong token', async () => {
    const o = await setUpOwner();
    await expect(recovery.recover('the_owner', 'x'.repeat(43))).rejects.toThrow(/refused/);
    await expectUnchanged(o);
    expect(await lastAudit('owner.recovery_failed')).toBeDefined();
  });

  it("the owner's token used for another account (an admin trying to take over)", async () => {
    const o = await setUpOwner();
    await admin(h, 'an_admin');
    await expect(recovery.recover('an_admin', o.recoveryToken)).rejects.toThrow(/refused/);
    await expectUnchanged(o);
    // The owner's token is still valid: the failed attempt did not burn it.
    await expect(recovery.recover('the_owner', o.recoveryToken)).resolves.toBeDefined();
  });

  it('a token that was rotated away', async () => {
    const o = await setUpOwner();
    const [owner] = await h.db.select().from(users).where(eq(users.username, 'the_owner'));
    const rotated = await recovery.issue(owner!.id, owner!.id);
    await expect(recovery.recover('the_owner', o.recoveryToken)).rejects.toThrow(/refused/);
    await expectUnchanged(o);
    await expect(recovery.recover('the_owner', rotated)).resolves.toBeDefined();
  });

  it('a weak new password: refused, token kept', async () => {
    const o = await setUpOwner();
    await expect(recovery.recover('the_owner', o.recoveryToken, 'password123')).rejects.toThrow();
    await expectUnchanged(o);
    await expect(recovery.recover('the_owner', o.recoveryToken)).resolves.toBeDefined();
  });

  it('an unknown account', async () => {
    await setUpOwner();
    await expect(recovery.recover('nobody_here', 'x'.repeat(43))).rejects.toThrow(/refused/);
  });

  it('stops guessing after 5 failures in an hour, even with the right token', async () => {
    const o = await setUpOwner();
    for (let i = 0; i < 5; i++) {
      await expect(recovery.recover('the_owner', `wrong-${i}`.padEnd(43, 'x'))).rejects.toThrow();
    }
    await expect(recovery.recover('the_owner', o.recoveryToken)).rejects.toThrow(/Too many/);
    await expectUnchanged(o);
  });
});

describe('no HTTP route reaches recovery', () => {
  it('has no recover route under any likely path', async () => {
    const o = await setUpOwner();
    for (const path of [
      '/owner/recover',
      '/admin/owner/recover',
      '/auth/recover',
      '/auth/owner-recovery',
      '/governance/recover',
    ]) {
      const res = await h.http
        .post(`${API}${path}`)
        .set('Cookie', o.cookie)
        .send({ username: 'the_owner', token: o.recoveryToken });
      expect(res.status, path).toBe(404);
    }
    const router =
      h.app.getHttpAdapter().getInstance()._router ?? h.app.getHttpAdapter().getInstance().router;
    const paths: string[] = (router?.stack ?? [])
      .map((l: { route?: { path: string } }) => l.route?.path)
      .filter(Boolean);
    expect(paths.length).toBeGreaterThan(10);
    // The only "recover…" route is the user's own MFA recovery-code rotation.
    expect(paths.filter((p) => /recover/i.test(p))).toEqual(['/api/v1/auth/mfa/recovery-codes']);
    // The only owner route issues a new token (owner, fresh code); none uses one.
    expect(paths.filter((p) => /owner/i.test(p))).toEqual(['/api/v1/admin/owner/emergency-token']);
  });

  it('after recovery, the owner signs in and must set up MFA again', async () => {
    const o = await setUpOwner();
    await recovery.recover('the_owner', o.recoveryToken);
    const res = await login();
    expect(res.status).toBe(200);
    expect(res.body.mfaEnabled).toBe(false);
    // Re-enrolment works as normal.
    const again = await enableMfa(h, { username: 'the_owner', cookie: sessionCookie(res)! });
    expect(await signInWithCode(h, 'the_owner', nextTotp(h, again.secret))).toBeDefined();
  });
});
