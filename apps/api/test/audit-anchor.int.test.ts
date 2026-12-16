import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditAnchors } from '../src/db/schema';
import { AuditChainService } from '../src/modules/audit/audit-chain.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { Jobs } from '../src/modules/jobs/job-definitions';
import { JobsService } from '../src/modules/jobs/jobs.service';
import { API, moderator, owner } from './fixtures';
import { createHarness, Harness } from './harness';

/** The daily audit anchor: made, delivered, monitored, and caught up after downtime. */
let h: Harness;
let chain: AuditChainService;
const DAY = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  h = await createHarness();
  chain = h.app.get(AuditChainService);
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
  await h.db.execute(sql`TRUNCATE audit_anchors`);
});

const anchorMails = () =>
  h.mailer.sent.filter((m) => m.subject.startsWith('Security: audit log anchor for'));

describe('daily audit anchor', () => {
  it('without an owner, makes nothing (and the health view says so)', async () => {
    expect(await chain.ensureTodayAnchor()).toBeNull();
    expect(await h.db.select().from(auditAnchors)).toHaveLength(0);
  });

  it('makes one anchor per UTC day and emails the chain head to the owner', async () => {
    await owner(h, 'the_owner');
    const day = await chain.ensureTodayAnchor();
    await chain.ensureTodayAnchor(); // the hourly run again, same day
    await h.drainJobs();
    expect(anchorMails()).toHaveLength(1);
    const head = await chain.head();
    expect(anchorMails()[0]!.text).toContain(`Chain head (SHA-256): ${head.hash}`);
    expect(anchorMails()[0]!.subject).toBe(`Security: audit log anchor for ${day}`);
    // The emailed values verify against the chain.
    expect(await chain.matchesAnchor(head.seq, head.hash)).toBe(true);

    h.clock.advance(DAY);
    await chain.ensureTodayAnchor();
    await h.drainJobs();
    expect(anchorMails()).toHaveLength(2);
  });

  it('catches up through the job: a day missed while the API was down is made at the next run', async () => {
    await owner(h, 'the_owner');
    h.clock.advance(3 * DAY); // three days with no runs
    await h.app.get(JobsService).enqueue(Jobs.auditAnchor, {});
    await h.drainJobs();
    expect(await h.db.select().from(auditAnchors)).toHaveLength(1);
    expect(anchorMails()).toHaveLength(1);
  });

  it('reports delivery: pending, then sent; failed when the email job gives up', async () => {
    await owner(h, 'the_owner');
    await chain.ensureTodayAnchor();
    expect((await chain.latestAnchor())!.emailState).toBe('pending');
    await h.drainJobs();
    expect((await chain.latestAnchor())!.emailState).toBe('sent');

    h.clock.advance(DAY);
    await chain.ensureTodayAnchor();
    const [anchor] = await h.db
      .select()
      .from(auditAnchors)
      .orderBy(sql`day desc`)
      .limit(1);
    await h.db.execute(
      sql`UPDATE pgboss.job SET state = 'failed' WHERE id = ${anchor!.emailJobId}::uuid`,
    );
    expect((await chain.latestAnchor())!.emailState).toBe('failed');
  });

  it('the anchor is fixed to one chain position even while entries are written', async () => {
    await owner(h, 'the_owner');
    const audit = h.app.get(AuditService);
    await Promise.all([
      chain.ensureTodayAnchor(),
      ...Array.from({ length: 10 }, (_, i) =>
        audit.record({ actorUserId: null, action: 'x', targetType: 'x', targetId: `${i}` }),
      ),
    ]);
    const [anchor] = await h.db.select().from(auditAnchors);
    expect(await chain.matchesAnchor(anchor!.seq, anchor!.hash)).toBe(true);
    expect((await chain.verify()).ok).toBe(true);
  });
});

describe('system health view', () => {
  it('shows the owner the anchor state and failing jobs; reviewers cannot see it', async () => {
    const o = await owner(h, 'the_owner');
    let res = await h.http.get(`${API}/admin/system-health`).set('Cookie', o.cookie);
    expect(res.status).toBe(200);
    expect(res.body.problems).toContain('no_audit_anchor');

    await chain.ensureTodayAnchor();
    await h.drainJobs();
    res = await h.http.get(`${API}/admin/system-health`).set('Cookie', o.cookie);
    expect(res.body).toMatchObject({ ok: true, problems: [], auditAnchor: { emailState: 'sent' } });

    // A job in a dead-letter queue is a problem.
    await h.app.get(JobsService).enqueue(Jobs.email, {
      kind: 'email_verification',
      userId: '00000000-0000-0000-0000-000000000000',
    });
    await h.db.execute(
      sql`UPDATE pgboss.job SET state = 'failed' WHERE name = 'email.send' AND state = 'created'`,
    );
    res = await h.http.get(`${API}/admin/system-health`).set('Cookie', o.cookie);
    expect(res.body.problems).toContain('failed_jobs');
    expect(res.body.queues.find((q: { queue: string }) => q.queue === 'email.send').failed).toBe(1);

    h.clock.advance(27 * 60 * 60 * 1000);
    res = await h.http.get(`${API}/admin/system-health`).set('Cookie', o.cookie);
    expect(res.body.problems).toContain('audit_anchor_stale');

    const m = await moderator(h, 'a_reviewer');
    expect((await h.http.get(`${API}/admin/system-health`).set('Cookie', m.cookie)).status).toBe(
      403,
    );
  });
});
