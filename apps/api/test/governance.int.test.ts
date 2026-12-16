import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLogs, pendingRoleChanges, userRoles, users } from '../src/db/schema';
import {
  ADMIN_APPOINTMENT_DELAY_MS,
  GovernanceService,
} from '../src/modules/governance/governance.service';
import { Jobs } from '../src/modules/jobs/job-definitions';
import { STEP_UP_TTL_MS } from '../src/modules/identity/identity.constants';
import { Actor, admin, API, enableMfa, moderator, nextTotp, owner, verifiedUser } from './fixtures';
import { createHarness, Harness } from './harness';

let h: Harness;
let gov: GovernanceService;
const REASON = 'Runs the weekend cup operations';
const HOUR = 60 * 60 * 1000;

beforeAll(async () => {
  h = await createHarness();
  gov = h.app.get(GovernanceService);
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

const grant = (actor: Actor, body: object) =>
  h.http.post(`${API}/admin/staff/roles`).set('Cookie', actor.cookie).send(body);
const cancel = (actor: Actor, id: string, reason = 'Changed my mind about it') =>
  h.http
    .post(`${API}/admin/staff/pending/${id}/cancel`)
    .set('Cookie', actor.cookie)
    .send({ reason });

async function stepUp(actor: Actor & { secret: string }): Promise<void> {
  const res = await h.http
    .post(`${API}/auth/step-up`)
    .set('Cookie', actor.cookie)
    .send({ code: nextTotp(h, actor.secret) });
  expect(res.status).toBe(204);
}

async function isAdmin(username: string): Promise<boolean> {
  const rows = await h.db
    .select()
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(eq(users.username, username), eq(userRoles.role, 'admin')));
  return rows.length === 1;
}

async function ownerMail(subjectPart: string) {
  await h.drainJobs();
  return h.mailer.sent.find(
    (m) => m.to === 'the_owner@example.com' && m.subject.includes(subjectPart),
  );
}

describe('admin appointment (24-hour delay, owner only)', () => {
  it('is pending for 24 hours with no admin access, then applies; the owner is told at each step', async () => {
    const o = await owner(h, 'the_owner');
    const candidate = await verifiedUser(h, 'candidate');

    const res = await grant(o, { username: 'candidate', role: 'admin', reason: REASON });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('pending');
    const change = res.body.change;
    expect(new Date(change.effectiveAt).getTime() - h.clock.now().getTime()).toBe(
      ADMIN_APPOINTMENT_DELAY_MS,
    );
    expect(await isAdmin('candidate')).toBe(false);
    expect((await ownerMail('admin appointment requested for candidate'))?.text).toContain(REASON);

    // Pending admins have no privilege.
    const early = await h.http.get(`${API}/admin/overview`).set('Cookie', candidate.cookie);
    expect(early.status).toBe(403);
    expect(early.body.code).toBe('FORBIDDEN');

    // One minute before the deadline: nothing happens.
    h.clock.advance(ADMIN_APPOINTMENT_DELAY_MS - 60_000);
    expect(await gov.applyDue()).toBe(0);
    expect(await gov.apply(change.id)).toBe('not_due');
    expect(await isAdmin('candidate')).toBe(false);

    h.clock.advance(60_000);
    expect(await gov.applyDue()).toBe(1);
    expect(await isAdmin('candidate')).toBe(true);
    expect(await ownerMail('candidate is now an admin')).toBeDefined();
    expect(h.mailer.lastTo('candidate@example.com')?.subject).toBe(
      'Security: you are now a platform admin',
    );

    // The new admin still needs MFA before using the tools.
    const noMfa = await h.http.get(`${API}/admin/overview`).set('Cookie', candidate.cookie);
    expect(noMfa.body.code).toBe('MFA_ENROLLMENT_REQUIRED');
    await enableMfa(h, candidate);
    expect((await h.http.get(`${API}/admin/overview`).set('Cookie', candidate.cookie)).status).toBe(
      200,
    );
  });

  it('queues the apply job for the deadline, in the same transaction', async () => {
    const o = await owner(h, 'the_owner');
    await verifiedUser(h, 'candidate');
    const res = await grant(o, { username: 'candidate', role: 'admin', reason: REASON });
    const jobs = await h.db.execute<{ data: { changeId: string }; start_after: Date }>(
      sql`SELECT data, start_after FROM pgboss.job WHERE name = ${Jobs.roleChangeApply.name}`,
    );
    expect(jobs.rows).toHaveLength(1);
    expect(jobs.rows[0]!.data.changeId).toBe(res.body.change.id);
    expect(new Date(jobs.rows[0]!.start_after).toISOString()).toBe(res.body.change.effectiveAt);
    // Running the queue now does nothing: the job is not due.
    await h.drainJobs();
    expect(await isAdmin('candidate')).toBe(false);
  });

  it('the owner can cancel before it applies; it then never applies', async () => {
    const o = await owner(h, 'the_owner');
    await verifiedUser(h, 'candidate');
    const { change } = (await grant(o, { username: 'candidate', role: 'admin', reason: REASON }))
      .body;
    h.clock.advance(HOUR);
    await stepUp(o);

    expect((await cancel(o, change.id)).status).toBe(204);
    expect((await ownerMail('admin appointment cancelled for candidate'))?.text).toContain(
      'Changed my mind',
    );
    h.clock.advance(ADMIN_APPOINTMENT_DELAY_MS);
    expect(await gov.applyDue()).toBe(0);
    expect(await gov.apply(change.id)).toBe('skipped');
    expect(await isAdmin('candidate')).toBe(false);

    await stepUp(o);
    const again = await cancel(o, change.id);
    expect(again.body.code).toBe('ROLE_CHANGE_NOT_PENDING');
  });

  it('cannot be cancelled after it applied', async () => {
    const o = await owner(h, 'the_owner');
    await verifiedUser(h, 'candidate');
    const { change } = (await grant(o, { username: 'candidate', role: 'admin', reason: REASON }))
      .body;
    h.clock.advance(ADMIN_APPOINTMENT_DELAY_MS);
    await gov.applyDue();
    await stepUp(o);
    const res = await cancel(o, change.id);
    expect(res.body.code).toBe('ROLE_CHANGE_NOT_PENDING');
    expect(await isAdmin('candidate')).toBe(true);
  });

  it('applying twice (job and sweep, or a retried job) grants once and logs once', async () => {
    const o = await owner(h, 'the_owner');
    await verifiedUser(h, 'candidate');
    const { change } = (await grant(o, { username: 'candidate', role: 'admin', reason: REASON }))
      .body;
    h.clock.advance(ADMIN_APPOINTMENT_DELAY_MS);
    const results = await Promise.all([gov.apply(change.id), gov.apply(change.id), gov.applyDue()]);
    expect(results.filter((r) => r === 'applied' || r === 1)).toHaveLength(1);
    const applied = await h.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'role.appointment_applied'));
    expect(applied).toHaveLength(1);
  });

  it('a cancel racing the apply: exactly one wins', async () => {
    const o = await owner(h, 'the_owner');
    await verifiedUser(h, 'candidate');
    const { change } = (await grant(o, { username: 'candidate', role: 'admin', reason: REASON }))
      .body;
    h.clock.advance(ADMIN_APPOINTMENT_DELAY_MS);
    await stepUp(o); // now due, and the owner's step-up is fresh
    const [applied, cancelled] = await Promise.all([gov.apply(change.id), cancel(o, change.id)]);
    const [row] = await h.db
      .select()
      .from(pendingRoleChanges)
      .where(eq(pendingRoleChanges.id, change.id));
    if (applied === 'applied') {
      expect(cancelled.body.code).toBe('ROLE_CHANGE_NOT_PENDING');
      expect(row!.status).toBe('applied');
      expect(await isAdmin('candidate')).toBe(true);
    } else {
      expect(cancelled.status).toBe(204);
      expect(row!.status).toBe('cancelled');
      expect(await isAdmin('candidate')).toBe(false);
    }
  });

  it('only the owner can appoint admins', async () => {
    await owner(h, 'the_owner');
    const a = await admin(h, 'an_admin');
    await verifiedUser(h, 'candidate');
    expect((await grant(a, { username: 'candidate', role: 'admin', reason: REASON })).status).toBe(
      403,
    );
    expect(await h.db.select().from(pendingRoleChanges)).toHaveLength(0);
  });

  it('refuses a second pending appointment, an existing admin, and yourself', async () => {
    const o = await owner(h, 'the_owner');
    await verifiedUser(h, 'candidate');
    await admin(h, 'already_admin');
    await grant(o, { username: 'candidate', role: 'admin', reason: REASON });
    expect(
      (await grant(o, { username: 'candidate', role: 'admin', reason: REASON })).body.code,
    ).toBe('ROLE_CHANGE_PENDING');
    expect(
      (await grant(o, { username: 'already_admin', role: 'admin', reason: REASON })).body.code,
    ).toBe('ROLE_ALREADY_HELD');
    expect(
      (await grant(o, { username: 'the_owner', role: 'admin', reason: REASON })).body.code,
    ).toBe('CANNOT_TARGET_SELF');
  });

  it('the owner role can never be granted through the API', async () => {
    const o = await owner(h, 'the_owner');
    await verifiedUser(h, 'candidate');
    const res = await grant(o, { username: 'candidate', role: 'owner', reason: REASON });
    expect(res.status).toBe(400);
  });
});

describe('platform reviewer grants', () => {
  it('an admin grants it at once, with a reason; the owner is told', async () => {
    await owner(h, 'the_owner');
    const a = await admin(h, 'an_admin');
    await verifiedUser(h, 'helper');
    const res = await grant(a, { username: 'helper', role: 'moderator', reason: REASON });
    expect(res.body).toEqual({ status: 'applied' });
    const grants = await h.db.select().from(auditLogs).where(eq(auditLogs.action, 'role.grant'));
    const entry = grants.find((g) => (g.metadata as { role: string }).role === 'moderator');
    expect(entry!.metadata).toMatchObject({ role: 'moderator', reason: REASON, source: 'api' });
    expect(entry!.actorUserId).not.toBeNull();
    expect(await ownerMail('moderator role granted to helper')).toBeDefined();
  });

  it('reviewers and players cannot grant roles', async () => {
    const m = await moderator(h, 'a_reviewer');
    const p = await verifiedUser(h, 'a_player');
    await verifiedUser(h, 'helper');
    expect((await grant(m, { username: 'helper', role: 'moderator', reason: REASON })).status).toBe(
      403,
    );
    expect((await grant(p, { username: 'helper', role: 'moderator', reason: REASON })).status).toBe(
      403,
    );
  });

  it('needs a reason, a fresh code and a verified account', async () => {
    const o = await owner(h, 'the_owner');
    await verifiedUser(h, 'helper');
    expect((await grant(o, { username: 'helper', role: 'moderator' })).status).toBe(400);
    await h.http
      .post(`${API}/auth/register`)
      .send({
        email: 'nv@example.com',
        username: 'not_verified',
        password: 'some long passphrase',
      });
    expect(
      (await grant(o, { username: 'not_verified', role: 'moderator', reason: REASON })).status,
    ).toBe(400);
    h.clock.advance(STEP_UP_TTL_MS + 1000);
    expect(
      (await grant(o, { username: 'helper', role: 'moderator', reason: REASON })).body.code,
    ).toBe('STEP_UP_REQUIRED');
  });
});

describe('staff list', () => {
  it('shows staff with their roles and MFA state, and pending appointments', async () => {
    const o = await owner(h, 'the_owner');
    await moderator(h, 'a_reviewer');
    await verifiedUser(h, 'candidate');
    await grant(o, { username: 'candidate', role: 'admin', reason: REASON });
    const res = await h.http.get(`${API}/admin/staff`).set('Cookie', o.cookie);
    expect(res.status).toBe(200);
    expect(res.body.staff).toEqual([
      expect.objectContaining({ username: 'a_reviewer', roles: ['moderator'], mfaEnabled: true }),
      expect.objectContaining({ username: 'the_owner', roles: ['owner'], mfaEnabled: true }),
    ]);
    expect(res.body.pending).toEqual([
      expect.objectContaining({
        username: 'candidate',
        role: 'admin',
        requestedBy: 'the_owner',
        reason: REASON,
      }),
    ]);
  });

  it('is hidden from reviewers', async () => {
    const m = await moderator(h, 'a_reviewer');
    expect((await h.http.get(`${API}/admin/staff`).set('Cookie', m.cookie)).status).toBe(403);
  });
});
