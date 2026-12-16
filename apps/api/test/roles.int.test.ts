import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLogs, userRoles, users } from '../src/db/schema';
import { RoleService } from '../src/modules/access/role.service';
import { Actor, admin, API, moderator, owner, verifiedUser } from './fixtures';
import { createHarness, Harness } from './harness';

let h: Harness;
const REASON = 'Testing role management rules';

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

const revoke = (actor: Actor, username: string, role: string, body: object = { reason: REASON }) =>
  h.http
    .post(`${API}/admin/staff/${username}/roles/${role}/revoke`)
    .set('Cookie', actor.cookie)
    .send(body);

async function rolesOf(username: string): Promise<string[]> {
  const rows = await h.db
    .select({ role: userRoles.role })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(eq(users.username, username));
  return rows.map((r) => r.role).sort();
}

describe('owner bootstrap (server CLI path)', () => {
  it('makes a verified account the owner, once', async () => {
    await owner(h, 'the_owner');
    expect(await rolesOf('the_owner')).toEqual(['owner']);
    await verifiedUser(h, 'second_owner');
    await expect(h.app.get(RoleService).bootstrapOwner('second_owner')).rejects.toThrow(/only one/);
    const [entry] = await h.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'role.owner_bootstrap'));
    expect(entry!.actorUserId).toBeNull();
  });

  it('refuses an account whose email is not verified', async () => {
    await h.http
      .post(`${API}/auth/register`)
      .send({ email: 'u@example.com', username: 'unverified', password: 'some long passphrase' });
    await expect(h.app.get(RoleService).bootstrapOwner('unverified')).rejects.toThrow(/verify/);
  });

  it('the database itself refuses a second owner', async () => {
    await owner(h, 'the_owner');
    await verifiedUser(h, 'intruder');
    const [intruder] = await h.db.select().from(users).where(eq(users.username, 'intruder'));
    await expect(
      h.db.insert(userRoles).values({ userId: intruder!.id, role: 'owner' }),
    ).rejects.toThrow();
  });
});

describe('revoking roles', () => {
  it('the owner removes an admin; the change is immediate and audited with its reason', async () => {
    const o = await owner(h, 'the_owner');
    const a = await admin(h, 'an_admin');
    expect((await h.http.get(`${API}/admin/audit-logs`).set('Cookie', a.cookie)).status).toBe(200);

    expect((await revoke(o, 'an_admin', 'admin')).status).toBe(204);
    expect(await rolesOf('an_admin')).toEqual([]);
    expect((await h.http.get(`${API}/admin/audit-logs`).set('Cookie', a.cookie)).status).toBe(403);

    const [entry] = await h.db.select().from(auditLogs).where(eq(auditLogs.action, 'role.revoke'));
    expect(entry!.metadata).toEqual({ role: 'admin', reason: REASON });
  });

  it('an admin cannot remove another admin', async () => {
    await owner(h, 'the_owner');
    const a = await admin(h, 'admin_one');
    await admin(h, 'admin_two');
    const res = await revoke(a, 'admin_two', 'admin');
    expect(res.status).toBe(403);
    expect(await rolesOf('admin_two')).toEqual(['admin']);
  });

  it('an admin removes a platform reviewer, and the owner is told', async () => {
    await owner(h, 'the_owner');
    const a = await admin(h, 'an_admin');
    await moderator(h, 'a_reviewer');
    await h.drainJobs();
    h.mailer.clear();
    expect((await revoke(a, 'a_reviewer', 'moderator')).status).toBe(204);
    await h.drainJobs();
    const notice = h.mailer.lastTo('the_owner@example.com');
    expect(notice?.subject).toBe('Security: moderator role removed from a_reviewer');
    expect(notice?.text).toContain(REASON);
  });

  it('a platform reviewer cannot remove roles', async () => {
    const m = await moderator(h, 'a_reviewer');
    await moderator(h, 'other_reviewer');
    expect((await revoke(m, 'other_reviewer', 'moderator')).status).toBe(403);
  });

  it('nobody can remove the owner through the API', async () => {
    await owner(h, 'the_owner');
    const a = await admin(h, 'an_admin');
    const res = await revoke(a, 'the_owner', 'owner');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('OWNER_IMMUTABLE');
    expect(await rolesOf('the_owner')).toEqual(['owner']);
  });

  it('requires a written reason, a held role, a real role and another person', async () => {
    const o = await owner(h, 'the_owner');
    await verifiedUser(h, 'plain_user');
    expect((await revoke(o, 'plain_user', 'moderator', {})).status).toBe(400);
    expect((await revoke(o, 'plain_user', 'moderator', { reason: 'short' })).status).toBe(400);
    const notHeld = await revoke(o, 'plain_user', 'moderator');
    expect(notHeld.status).toBe(409);
    expect(notHeld.body.code).toBe('ROLE_NOT_HELD');
    expect((await revoke(o, 'plain_user', 'superuser')).status).toBe(404);
    const self = await revoke(o, 'the_owner', 'admin');
    expect(self.body.code).toBe('CANNOT_TARGET_SELF');
  });

  it('a regular user gets 403', async () => {
    const u = await verifiedUser(h, 'plain_user');
    await moderator(h, 'a_reviewer');
    expect((await revoke(u, 'a_reviewer', 'moderator')).status).toBe(403);
    const still = await h.db
      .select()
      .from(userRoles)
      .innerJoin(users, eq(users.id, userRoles.userId))
      .where(and(eq(users.username, 'a_reviewer'), eq(userRoles.role, 'moderator')));
    expect(still).toHaveLength(1);
  });
});
