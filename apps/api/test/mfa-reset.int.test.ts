import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  auditLogs,
  authTokens,
  mfaRecoveryCodes,
  mfaResetRequests,
  sessions,
  userMfa,
  userRoles,
  users,
} from '../src/db/schema';
import { RoleService } from '../src/modules/access/role.service';
import { MfaResetService } from '../src/modules/governance/mfa-reset.service';
import {
  Actor,
  admin,
  API,
  enableMfa,
  MfaActor,
  moderator,
  nextTotp,
  owner,
  PASSWORD,
  player,
  verifiedUser,
} from './fixtures';
import { createHarness, Harness, sessionCookie, tokenFromMail } from './harness';

let h: Harness;
let resets: MfaResetService;
const HOUR = 60 * 60 * 1000;
const STATEMENT = 'My phone was stolen last week and I never printed my recovery codes.';
const REASON = 'Checked identity on a live call with the player';

beforeAll(async () => {
  h = await createHarness();
  resets = h.app.get(MfaResetService);
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

async function userId(username: string): Promise<string> {
  const [u] = await h.db.select().from(users).where(eq(users.username, username));
  return u!.id;
}

async function challenge(username: string): Promise<string> {
  const res = await h.http
    .post(`${API}/auth/login`)
    .send({ identifier: username, password: PASSWORD });
  expect(res.status).toBe(200);
  expect(res.body.mfaRequired).toBe(true);
  return res.body.challengeToken as string;
}

const ask = (challengeToken: string, statement = STATEMENT) =>
  h.http.post(`${API}/auth/mfa/reset-request`).send({ challengeToken, statement });

/** Opens a request and confirms it from the email, ready for review. Returns its id. */
async function openRequest(username: string): Promise<string> {
  const asked = await ask(await challenge(username));
  expect(asked.status, JSON.stringify(asked.body)).toBe(202);
  const token = await tokenFromMail(h, `${username}@example.com`, '/mfa-reset/confirm');
  const confirm = await h.http.post(`${API}/auth/mfa/reset-request/confirm`).send({ token });
  expect(confirm.status).toBe(204);
  const [row] = await h.db
    .select()
    .from(mfaResetRequests)
    .where(eq(mfaResetRequests.userId, await userId(username)));
  expect(row!.status).toBe('pending_review');
  return row!.id;
}

async function stepUp(actor: MfaActor): Promise<void> {
  const res = await h.http
    .post(`${API}/auth/step-up`)
    .set('Cookie', actor.cookie)
    .send({ code: nextTotp(h, actor.secret) });
  expect(res.status).toBe(204);
}

const decide = (actor: Actor, id: string, verb: 'approve' | 'reject', reason = REASON) =>
  h.http.post(`${API}/admin/mfa-resets/${id}/${verb}`).set('Cookie', actor.cookie).send({ reason });

async function mfaPlayer(username: string): Promise<MfaActor> {
  return enableMfa(h, await player(h, username));
}

async function status(id: string) {
  const [row] = await h.db.select().from(mfaResetRequests).where(eq(mfaResetRequests.id, id));
  return row!;
}

async function actions(targetId: string): Promise<string[]> {
  const rows = await h.db.select().from(auditLogs).where(eq(auditLogs.targetId, targetId));
  return rows.map((r) => r.action);
}

describe('a player who lost the phone and the codes', () => {
  it('requests, confirms by email, is approved, and is reset after the window', async () => {
    const p = await mfaPlayer('lost_phone');
    const a = await admin(h);
    const pid = await userId('lost_phone');
    const id = await openRequest('lost_phone');

    // The review queue shows it, with the statement and no staff flag.
    const list = await h.http.get(`${API}/admin/mfa-resets`).set('Cookie', a.cookie);
    expect(list.status).toBe(200);
    expect(list.body.items[0]).toMatchObject({
      id,
      username: 'lost_phone',
      isStaff: false,
      statement: STATEMENT,
    });

    await stepUp(a);
    expect((await decide(a, id, 'approve')).status).toBe(204);
    const approved = await status(id);
    expect(approved.status).toBe('approved');
    expect(approved.executesAt!.getTime() - approved.decidedAt!.getTime()).toBe(24 * HOUR);

    // During the window nothing changes yet, and the user got a cancel link.
    await h.drainJobs();
    expect(await h.db.select().from(userMfa).where(eq(userMfa.userId, pid))).toHaveLength(1);
    const cancelMail = h.mailer.sent.find(
      (m) => m.to === 'lost_phone@example.com' && m.subject.includes('two-step reset approved'),
    );
    expect(cancelMail?.text).toContain('/mfa-reset/cancel?token=');
    // The owner is told about every approval, also for players.
    // (No owner exists in this test; see the staff test for the owner email.)

    // Not due yet: the job refuses, so pg-boss retries it later.
    expect(await resets.execute(id)).toBe('not_due');

    h.clock.advance(24 * HOUR + 1000);
    const open = await challenge('lost_phone'); // a challenge opened before the reset
    expect(await resets.sweep()).toMatchObject({ executed: 1 });

    expect((await status(id)).status).toBe('completed');
    expect(await h.db.select().from(userMfa).where(eq(userMfa.userId, pid))).toHaveLength(0);
    expect(
      await h.db.select().from(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, pid)),
    ).toHaveLength(0);
    const live = await h.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.userId, pid), isNull(sessions.revokedAt)));
    expect(live).toHaveLength(0);
    // The old session is gone and the open challenge no longer works.
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', p.cookie)).status).toBe(401);
    const reuse = await h.http
      .post(`${API}/auth/login/mfa`)
      .send({ challengeToken: open, code: p.recoveryCodes[0] });
    expect(reuse.status).toBe(401);
    // Old recovery codes are gone too.
    const openTokens = await h.db
      .select()
      .from(authTokens)
      .where(and(eq(authTokens.userId, pid), isNull(authTokens.consumedAt)));
    expect(openTokens.filter((t) => t.purpose !== 'email_verification')).toHaveLength(0);

    // Password alone works now; the user is told to turn MFA on again.
    const signIn = await h.http
      .post(`${API}/auth/login`)
      .send({ identifier: 'lost_phone', password: PASSWORD });
    expect(signIn.status).toBe(200);
    expect(signIn.body.mfaRequired).toBeUndefined();
    await h.drainJobs();
    expect(
      h.mailer.sent.find(
        (m) =>
          m.to === 'lost_phone@example.com' &&
          m.subject.includes('two-step verification was reset'),
      ),
    ).toBeDefined();

    expect(await actions(pid)).toEqual(
      expect.arrayContaining([
        'mfa.reset_requested',
        'mfa.reset_email_confirmed',
        'mfa.reset_approved',
        'mfa.reset_completed',
      ]),
    );
    // Running it again does nothing (the job and the sweep may both run).
    expect(await resets.execute(id)).toBe('skipped');
  });

  it('never stores the challenge, the email link or a code in the audit log', async () => {
    await mfaPlayer('quiet_one');
    const token = await challenge('quiet_one');
    await ask(token);
    const link = await tokenFromMail(h, 'quiet_one@example.com', '/mfa-reset/confirm');
    await h.http.post(`${API}/auth/mfa/reset-request/confirm`).send({ token: link });
    const rows = await h.db.select().from(auditLogs);
    const dump = JSON.stringify(rows);
    expect(dump).not.toContain(token);
    expect(dump).not.toContain(link);
  });
});

describe('who can open a request', () => {
  it('needs a live sign-in challenge (the password), not just a username', async () => {
    await mfaPlayer('target_one');
    expect((await ask('not-a-real-challenge')).status).toBe(401);
    const res = await h.http
      .post(`${API}/auth/mfa/reset-request`)
      .send({ username: 'target_one', statement: STATEMENT });
    expect(res.status).toBe(400); // strict schema: no way to name an account
    expect(await h.db.select().from(mfaResetRequests)).toHaveLength(0);
  });

  it('rejects an expired challenge', async () => {
    await mfaPlayer('slow_one');
    const token = await challenge('slow_one');
    h.clock.advance(6 * 60 * 1000);
    expect((await ask(token)).status).toBe(401);
  });

  it('allows one open request per account', async () => {
    await mfaPlayer('twice');
    expect((await ask(await challenge('twice'))).status).toBe(202);
    const again = await ask(await challenge('twice'));
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('MFA_RESET_EXISTS');
  });

  it('is rate limited per account', async () => {
    await mfaPlayer('spammer');
    const id = await userId('spammer');
    for (let i = 0; i < 3; i++) {
      expect((await ask(await challenge('spammer'))).status).toBe(202);
      await h.db
        .update(mfaResetRequests)
        .set({ status: 'cancelled' })
        .where(eq(mfaResetRequests.userId, id));
    }
    expect((await ask(await challenge('spammer'))).status).toBe(429);
  });

  it('cannot be reviewed before the email is confirmed', async () => {
    await mfaPlayer('unconfirmed');
    const a = await admin(h);
    await ask(await challenge('unconfirmed'));
    const [row] = await h.db.select().from(mfaResetRequests);
    await stepUp(a);
    const res = await decide(a, row!.id, 'approve');
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('MFA_RESET_NOT_OPEN');
  });
});

describe('who can decide', () => {
  it('players: admins and the owner; not moderators or players', async () => {
    await mfaPlayer('needs_help');
    const id = await openRequest('needs_help');
    const m = await moderator(h);
    const other = await verifiedUser(h, 'bystander');
    expect((await h.http.get(`${API}/admin/mfa-resets`).set('Cookie', m.cookie)).status).toBe(403);
    expect((await h.http.get(`${API}/admin/mfa-resets`).set('Cookie', other.cookie)).status).toBe(
      403,
    );
    await stepUp(m);
    expect((await decide(m, id, 'approve')).status).toBe(403);
    expect((await status(id)).status).toBe('pending_review');
  });

  it('needs a fresh code (step-up) and a written reason', async () => {
    await mfaPlayer('needs_help');
    const id = await openRequest('needs_help');
    const a = await admin(h);
    h.clock.advance(10 * 60 * 1000); // the step-up from enrolment has expired
    const noStepUp = await decide(a, id, 'approve');
    expect(noStepUp.status).toBe(403);
    expect(noStepUp.body.code).toBe('STEP_UP_REQUIRED');
    await stepUp(a);
    expect((await decide(a, id, 'approve', 'ok')).status).toBe(400);
    expect((await status(id)).status).toBe('pending_review');
  });

  it('staff: only the owner decides, and the reset removes the staff roles', async () => {
    const o = await owner(h, 'the_owner');
    const a = await admin(h);
    const m = await moderator(h, 'lost_mod');
    const mid = await userId('lost_mod');
    const id = await openRequest('lost_mod');

    // The owner was told a staff account asked.
    await h.drainJobs();
    expect(
      h.mailer.sent.find(
        (x) => x.to === 'the_owner@example.com' && x.subject.includes('lost_mod asked'),
      ),
    ).toBeDefined();

    await stepUp(a);
    const byAdmin = await decide(a, id, 'approve');
    expect(byAdmin.status).toBe(403);

    await stepUp(o);
    expect((await decide(o, id, 'approve')).status).toBe(204);
    await h.drainJobs();
    expect(
      h.mailer.sent.find(
        (x) =>
          x.to === 'the_owner@example.com' &&
          x.subject.includes('two-step reset approved for lost_mod'),
      ),
    ).toBeDefined();
    // Still a moderator during the window (they can't act without the second factor anyway).
    expect(await h.db.select().from(userRoles).where(eq(userRoles.userId, mid))).toHaveLength(1);

    h.clock.advance(24 * HOUR + 1000);
    await resets.sweep();
    const done = await status(id);
    expect(done.status).toBe('completed');
    expect(done.removedRoles).toEqual(['moderator']);
    expect(await h.db.select().from(userRoles).where(eq(userRoles.userId, mid))).toHaveLength(0);
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', m.cookie)).status).toBe(401);

    // The role comes back only through a normal appointment, which needs MFA again to be usable.
    await h.app.get(RoleService).grant('lost_mod', 'moderator', null);
    const back = await h.http
      .post(`${API}/auth/login`)
      .send({ identifier: 'lost_mod', password: PASSWORD });
    const cookie = sessionCookie(back)!;
    const queue = await h.http.get(`${API}/admin/clan-applications`).set('Cookie', cookie);
    expect(queue.status).toBe(403);
    expect(queue.body.code).toBe('MFA_ENROLLMENT_REQUIRED');
  });

  it('nobody decides their own request', async () => {
    await owner(h, 'the_owner');
    const a = await admin(h, 'lost_admin');
    const id = await openRequest('lost_admin');
    await stepUp(a);
    const res = await decide(a, id, 'approve');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('CANNOT_TARGET_SELF');
  });

  it("the owner's own request can't be decided by anyone: the CLI break-glass is the only path", async () => {
    await owner(h, 'the_owner');
    const a = await admin(h);
    const id = await openRequest('the_owner');
    await stepUp(a);
    expect((await decide(a, id, 'approve')).status).toBe(403);
    expect((await status(id)).status).toBe('pending_review');
  });

  it('a rejection keeps the account as it was and tells the user why', async () => {
    const p = await mfaPlayer('maybe_not');
    const a = await admin(h);
    const id = await openRequest('maybe_not');
    await stepUp(a);
    expect((await decide(a, id, 'reject', 'Could not confirm who is asking')).status).toBe(204);
    expect((await status(id)).status).toBe('rejected');
    expect((await h.http.get(`${API}/auth/me`).set('Cookie', p.cookie)).status).toBe(200);
    await h.drainJobs();
    const mail = h.mailer.sent.find(
      (m) => m.to === 'maybe_not@example.com' && m.subject.includes('declined'),
    );
    expect(mail?.text).toContain('Could not confirm who is asking');
    // A decided request can't be decided again.
    expect((await decide(a, id, 'approve')).status).toBe(409);
  });
});

describe('the cancellation window', () => {
  async function approvedFor(username: string) {
    const p = await mfaPlayer(username);
    const a = await admin(h);
    const id = await openRequest(username);
    await stepUp(a);
    expect((await decide(a, id, 'approve')).status).toBe(204);
    return { id, p };
  }

  it('the cancel link in the email stops the reset', async () => {
    const { id } = await approvedFor('not_me');
    const token = await tokenFromMail(h, 'not_me@example.com', '/mfa-reset/cancel');
    expect((await h.http.post(`${API}/auth/mfa/reset-request/cancel`).send({ token })).status).toBe(
      204,
    );
    expect((await status(id)).status).toBe('cancelled');
    h.clock.advance(25 * HOUR);
    await resets.sweep();
    expect((await status(id)).status).toBe('cancelled');
    expect(
      await h.db
        .select()
        .from(userMfa)
        .where(eq(userMfa.userId, await userId('not_me'))),
    ).toHaveLength(1);
    // The link works once.
    expect((await h.http.post(`${API}/auth/mfa/reset-request/cancel`).send({ token })).status).toBe(
      400,
    );
  });

  it('any signed-in session of the account can cancel it', async () => {
    // The real owner is still signed in on their old device.
    const { id, p } = await approvedFor('still_here');
    const cookie = p.cookie;
    const mine = await h.http.get(`${API}/me/mfa-reset`).set('Cookie', cookie);
    expect(mine.body.request).toMatchObject({ id, status: 'approved' });
    expect((await h.http.post(`${API}/me/mfa-reset/cancel`).set('Cookie', cookie)).status).toBe(
      204,
    );
    expect((await status(id)).status).toBe('cancelled');
  });

  it('a cancel link expires when the window ends', async () => {
    await approvedFor('late_click');
    const token = await tokenFromMail(h, 'late_click@example.com', '/mfa-reset/cancel');
    h.clock.advance(24 * HOUR + 1000);
    expect((await h.http.post(`${API}/auth/mfa/reset-request/cancel`).send({ token })).status).toBe(
      400,
    );
  });
});

describe('expiry', () => {
  it('drops unconfirmed requests after 24 hours and undecided ones after 14 days', async () => {
    await mfaPlayer('never_confirmed');
    await ask(await challenge('never_confirmed'));
    await mfaPlayer('never_decided');
    const undecided = await openRequest('never_decided');

    h.clock.advance(24 * HOUR + 1000);
    expect((await resets.sweep()).expired).toBe(1);
    expect((await status(undecided)).status).toBe('pending_review');

    h.clock.advance(13 * 24 * HOUR);
    expect((await resets.sweep()).expired).toBe(1);
    expect((await status(undecided)).status).toBe('expired');
    // A new request is possible again.
    expect((await ask(await challenge('never_decided'))).status).toBe(202);
  });
});
