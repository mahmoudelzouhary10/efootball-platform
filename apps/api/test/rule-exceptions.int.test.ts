import { ORGANIZER_POLICY_VERSION } from '@efp/contracts';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RuleExceptionService } from '../src/modules/competitions/rule-exception.service';
import { Jobs } from '../src/modules/jobs/job-definitions';
import {
  auditLogs,
  competitionRuleVersions,
  competitions,
  organizerProfiles,
  ruleExceptionNotices,
  ruleExceptions,
  users,
} from '../src/db/schema';
import {
  Actor,
  admin,
  API,
  enableMfa,
  MfaActor,
  moderator,
  nextTotp,
  owner,
  verifiedUser,
} from './fixtures';
import { createHarness, Harness } from './harness';

/**
 * P03-03: the critical-rule freeze at registration opening and the versioned rule exception
 * process (plan §1.1, §1.3, §2.1; matrix §4).
 */
let h: Harness;
const DAY = 24 * 3_600_000;
const REASON = 'Venue change forces a shorter knockout';
const SLUG = 'delta-cup';

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
});

async function organizer(
  username: string,
  tier: 'community' | 'verified' | 'official' = 'verified',
): Promise<MfaActor> {
  const actor = await enableMfa(h, await verifiedUser(h, username));
  const res = await post(actor, '/me/organizer/policy', { version: ORGANIZER_POLICY_VERSION });
  expect(res.status).toBe(204);
  if (tier !== 'community') {
    const [u] = await h.db.select({ id: users.id }).from(users).where(eq(users.username, username));
    await h.db
      .update(organizerProfiles)
      .set({ tier, verifiedAt: h.clock.now() })
      .where(eq(organizerProfiles.userId, u!.id));
  }
  return actor;
}

const rules = (over: Record<string, unknown> = {}) => ({
  format: { type: 'single_elimination' },
  capacity: 32,
  gamesPerEncounter: 1,
  seedingMethod: 'random_draw',
  deadlines: { resultSubmissionHours: 24, noShowMinutes: 15, postponement: 'not_allowed' },
  evidencePolicy: 'screenshot',
  description: 'Delta cup',
  ...over,
});

const post = (a: Actor, path: string, body: unknown = {}) =>
  h.http
    .post(`${API}${path}`)
    .set('Cookie', a.cookie)
    .send(body as object);
const get = (path: string, a: Actor) => h.http.get(`${API}${path}`).set('Cookie', a.cookie);

async function stepUp(a: MfaActor) {
  expect((await post(a, '/auth/step-up', { code: nextTotp(h, a.secret) })).status).toBe(204);
}

/** A published competition whose registration has opened (rules frozen). */
async function openCompetition(org: MfaActor, over: Record<string, unknown> = {}) {
  const now = h.clock.now().getTime();
  const created = await post(org, '/competitions', {
    name: 'Delta Cup',
    slug: SLUG,
    entryType: 'individual',
    visibility: 'public',
    timezone: 'Africa/Cairo',
    registrationOpensAt: new Date(now + DAY).toISOString(),
    registrationClosesAt: new Date(now + 10 * DAY).toISOString(),
    rules: rules(),
    ...over,
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  return created.body;
}

async function publishAndOpen(org: MfaActor) {
  const pub = await post(org, `/competitions/${SLUG}/publish`, { version: 1 });
  expect(pub.status, JSON.stringify(pub.body)).toBe(200);
  h.clock.advance(DAY);
  const open = await post(org, `/competitions/${SLUG}/open-registration`, {
    version: pub.body.version,
  });
  expect(open.status, JSON.stringify(open.body)).toBe(200);
  return open.body;
}

const exceptionRequest = (over: Record<string, unknown> = {}) => ({
  baseVersionNo: 1,
  rules: rules({ capacity: 16 }),
  changelog: 'Field reduced to 16',
  reason: REASON,
  affectedRounds: 'Round 1 is removed; the bracket starts at the round of 16',
  affectedParticipants: 'Every registered player; places 17 to 32 move to the waiting list',
  ...over,
});

async function rejectsWith(p: Promise<unknown>, re: RegExp): Promise<void> {
  const err = await p.then(
    () => null,
    (e: unknown) => e as { message: string; cause?: { message: string } },
  );
  expect(err, 'expected the statement to fail').not.toBeNull();
  expect(`${err!.message} ${err!.cause?.message ?? ''}`).toMatch(re);
}

const audit = async (competitionId: string) =>
  (
    await h.db
      .select({ action: auditLogs.action })
      .from(auditLogs)
      .where(and(eq(auditLogs.targetType, 'competition'), eq(auditLogs.targetId, competitionId)))
      .orderBy(auditLogs.seq)
  ).map((r) => r.action);

describe('freeze when registration opens', () => {
  it('opening is refused before the published time, then freezes the critical rules', async () => {
    const org = await organizer('org_frz');
    const c = await openCompetition(org);
    const pub = await post(org, `/competitions/${SLUG}/publish`, { version: 1 });
    const early = await post(org, `/competitions/${SLUG}/open-registration`, {
      version: pub.body.version,
    });
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('COMPETITION_STATE');
    h.clock.advance(DAY);
    const open = await post(org, `/competitions/${SLUG}/open-registration`, {
      version: pub.body.version,
    });
    expect(open.body.status).toBe('registration_open');
    const [row] = await h.db.select().from(competitions).where(eq(competitions.id, c.id));
    expect(row!.rulesFrozenAt).not.toBeNull();

    // Critical: refused without an exception. Non-critical: a plain new version, no approval.
    const critical = await post(org, `/competitions/${SLUG}/rules`, {
      baseVersionNo: 1,
      rules: rules({ capacity: 16 }),
      changelog: 'Smaller',
    });
    expect(critical.body.code).toBe('RULES_FROZEN');
    const text = await post(org, `/competitions/${SLUG}/rules`, {
      baseVersionNo: 1,
      rules: rules({ prizeText: 'Trophy and medals' }),
      changelog: 'Prize text',
    });
    expect(text.status, JSON.stringify(text.body)).toBe(201);
    expect(text.body.ruleHistory.at(-1)).toMatchObject({ versionNo: 2, critical: false });
    expect(await audit(c.id)).toEqual([
      'competition.created',
      'competition.published',
      'competition.registration_opened',
      'competition.rules_versioned',
    ]);
  });

  it('an Official competition needs an independent referee before registration opens', async () => {
    const off = await organizer('org_offi', 'official');
    await openCompetition(off, { isOfficial: true });
    const own = await owner(h);
    await stepUp(own);
    await post(own, `/admin/competitions/${SLUG}/capacity-review/approve`, {
      ruleVersionNo: 1,
      reason: REASON,
    });
    const v = (await get(`/competitions/${SLUG}/manage`, off)).body.version;
    const pub = await post(off, `/competitions/${SLUG}/publish`, { version: v });
    expect(pub.status, JSON.stringify(pub.body)).toBe(200);
    h.clock.advance(DAY);
    const noRef = await post(off, `/competitions/${SLUG}/open-registration`, {
      version: pub.body.version,
    });
    expect(noRef.status).toBe(422);
    expect(noRef.body.errors.staff).toBeDefined();
    await verifiedUser(h, 'indie_ref');
    const appointed = await post(off, `/competitions/${SLUG}/staff`, {
      username: 'indie_ref',
      role: 'referee',
      reason: REASON,
    });
    expect(appointed.status).toBe(201);
    expect(
      (
        await post(off, `/competitions/${SLUG}/open-registration`, {
          version: appointed.body.version,
        })
      ).status,
    ).toBe(200);
  });
});

describe('the exception workflow', () => {
  it('request → reject → request again → approve → notices queued → applied once', async () => {
    const org = await organizer('org_flow');
    const c = await openCompetition(org);
    await publishAndOpen(org);
    await verifiedUser(h, 'flow_ref');
    await post(org, `/competitions/${SLUG}/staff`, {
      username: 'flow_ref',
      role: 'referee',
      reason: REASON,
    });
    const reviewer = await moderator(h);

    // The request names the critical fields, rounds and people affected.
    const asked = await post(org, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest());
    expect(asked.status, JSON.stringify(asked.body)).toBe(201);
    const [first] = asked.body.ruleExceptions;
    expect(first).toMatchObject({
      status: 'pending',
      fromVersion: 1,
      toVersion: 2,
      changedFields: ['capacity'],
      entrantsAtRequest: 0,
      requestedBy: 'org_flow',
      affectedRounds: expect.stringContaining('Round 1'),
      affectedParticipants: expect.stringContaining('waiting list'),
    });
    const queue = await get('/admin/rule-exceptions', reviewer);
    expect(queue.status).toBe(200);
    expect(queue.body.items.map((i: { id: string }) => i.id)).toEqual([first.id]);

    // Rejected with a reason: the current rules stay, the requester and organizer are told.
    const rejected = await post(reviewer, `/admin/rule-exceptions/${first.id}/reject`, {
      reason: 'Players were promised 32 places',
    });
    expect(rejected.body).toMatchObject({
      status: 'rejected',
      decidedBy: 'site_mod',
      decisionReason: 'Players were promised 32 places',
    });
    await h.drainJobs();
    expect(
      h.mailer.sent.filter((m) => m.subject.includes('rule change request rejected')),
    ).toHaveLength(1);

    const again = await post(
      org,
      `/competitions/${SLUG}/rule-exceptions`,
      exceptionRequest({ reason: 'Venue capacity confirmed at 16 stations' }),
    );
    const second = again.body.ruleExceptions.find(
      (e: { status: string }) => e.status === 'pending',
    );
    h.mailer.clear();

    const approved = await post(reviewer, `/admin/rule-exceptions/${second.id}/approve`, {
      reason: 'Venue letter checked',
    });
    expect(approved.status, JSON.stringify(approved.body)).toBe(200);
    expect(approved.body.status).toBe('approved');
    // Not in force yet: one tracked notice per person, queued; nobody is notified yet.
    expect(approved.body.notifiedAt).toBeNull();
    expect(approved.body.appliedAt).toBeNull();
    expect(approved.body.notices).toMatchObject({ queued: 2, accepted: 0, failed: 0, waived: 0 });
    const before = (await get(`/competitions/${SLUG}/manage`, org)).body;
    expect(before.rules.versionNo).toBe(1);
    expect(before.capacity).toBe(32);

    await h.drainJobs();
    const notices = h.mailer.sent.filter((m) => m.subject === 'Delta Cup: the rules are changing');
    expect(notices.map((m) => m.to).sort()).toEqual([
      'flow_ref@example.com',
      'org_flow@example.com',
    ]);
    expect(notices[0]!.text).toContain('number of places');
    expect(notices[0]!.text).toContain('Rounds affected: Round 1 is removed');
    const after = (await get(`/competitions/${SLUG}/manage`, org)).body;
    expect(after.rules.versionNo).toBe(2);
    expect(after.capacity).toBe(16);
    expect(after.ruleHistory.at(-1)).toMatchObject({ versionNo: 2, critical: true });
    const [version2] = await h.db
      .select()
      .from(competitionRuleVersions)
      .where(
        and(
          eq(competitionRuleVersions.competitionId, c.id),
          eq(competitionRuleVersions.versionNo, 2),
        ),
      );
    expect(version2!.exceptionId).toBe(second.id);
    const [stored] = await h.db
      .select()
      .from(ruleExceptions)
      .where(eq(ruleExceptions.id, second.id));
    expect(stored!.appliedAt!.getTime()).toBeGreaterThanOrEqual(stored!.notifiedAt!.getTime());

    // Applying again (a duplicate or retried job) changes nothing.
    expect(await h.app.get(RuleExceptionService).apply(second.id)).toBe('nothing_to_do');
    const versions = await h.db
      .select()
      .from(competitionRuleVersions)
      .where(eq(competitionRuleVersions.competitionId, c.id));
    expect(versions).toHaveLength(2);

    expect(await audit(c.id)).toEqual([
      'competition.created',
      'competition.published',
      'competition.registration_opened',
      'competition.staff_appointed',
      'competition.rule_exception_requested',
      'competition.rule_exception_rejected',
      'competition.rule_exception_requested',
      'competition.rule_exception_approved',
      'competition.rule_exception_applied',
    ]);
  });

  it('requests are refused when stale, not critical, before the freeze, duplicated or incomplete', async () => {
    const org = await organizer('org_req');
    await openCompetition(org);
    const before = await post(org, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest());
    expect(before.body.code).toBe('COMPETITION_STATE');
    await publishAndOpen(org);
    expect(
      (
        await post(
          org,
          `/competitions/${SLUG}/rule-exceptions`,
          exceptionRequest({ baseVersionNo: 3 }),
        )
      ).body.code,
    ).toBe('COMPETITION_STALE');
    const notCritical = await post(
      org,
      `/competitions/${SLUG}/rule-exceptions`,
      exceptionRequest({ rules: rules({ description: 'New text' }) }),
    );
    expect(notCritical.status).toBe(422);
    const overCap = await post(
      org,
      `/competitions/${SLUG}/rule-exceptions`,
      exceptionRequest({ rules: rules({ capacity: 300 }) }),
    );
    expect(overCap.body.code).toBe('COMPETITION_INVALID');
    const missing = await post(org, `/competitions/${SLUG}/rule-exceptions`, {
      ...exceptionRequest(),
      affectedRounds: undefined,
    });
    expect(missing.status).toBe(400);
    expect(
      (await post(org, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest())).status,
    ).toBe(201);
    expect(
      (await post(org, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest())).body.code,
    ).toBe('RULE_EXCEPTION_OPEN');
    // While a request is open, other rule versions wait, even non-critical ones.
    const text = await post(org, `/competitions/${SLUG}/rules`, {
      baseVersionNo: 1,
      rules: rules({ prizeText: 'Medals' }),
      changelog: 'Prize text',
    });
    expect(text.body.code).toBe('RULE_EXCEPTION_OPEN');
    const outsider = await enableMfa(h, await verifiedUser(h, 'nobody'));
    expect(
      (await post(outsider, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest())).status,
    ).toBe(404);
  });

  it('withdrawing frees the competition for a new request', async () => {
    const org = await organizer('org_wd');
    await openCompetition(org);
    await publishAndOpen(org);
    const asked = await post(org, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest());
    const id = asked.body.ruleExceptions[0].id;
    const withdrawn = await post(org, `/competitions/${SLUG}/rule-exceptions/${id}/withdraw`, {
      reason: 'Venue found more stations',
    });
    expect(withdrawn.body.ruleExceptions[0].status).toBe('withdrawn');
    const reviewer = await moderator(h);
    expect(
      (
        await post(reviewer, `/admin/rule-exceptions/${id}/approve`, {
          reason: 'Approving after it was withdrawn',
        })
      ).body.code,
    ).toBe('COMPETITION_STATE');
    expect(
      (await post(org, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest())).status,
    ).toBe(201);
  });
});

describe('who decides, and only once', () => {
  it('matrix §4: reviewer, admin or owner decide; never the requester, organizer or staff; players never', async () => {
    const org = await organizer('org_dec');
    await openCompetition(org);
    await publishAndOpen(org);
    const adm = await admin(h);
    // The admin is competition staff here, so cannot decide this competition's request.
    await post(org, `/competitions/${SLUG}/staff`, {
      username: 'site_admin',
      role: 'competition_moderator',
      reason: REASON,
    });
    const id = (await post(org, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest())).body
      .ruleExceptions[0].id;
    const player = await enableMfa(h, await verifiedUser(h, 'just_player'));
    expect(
      (await post(player, `/admin/rule-exceptions/${id}/approve`, { reason: REASON })).status,
    ).toBe(403);
    const asStaff = await post(adm, `/admin/rule-exceptions/${id}/approve`, { reason: REASON });
    expect(asStaff.status).toBe(409);
    expect(asStaff.body.code).toBe('REVIEWER_CONFLICT');
    // An organizer who is also a reviewer still cannot decide their own competition.
    await h.db.execute(
      sql`INSERT INTO user_roles (user_id, role) SELECT id, 'moderator' FROM users WHERE username = 'org_dec'`,
    );
    const ownDecision = await post(org, `/admin/rule-exceptions/${id}/approve`, { reason: REASON });
    expect(ownDecision.body.code).toBe('REVIEWER_CONFLICT');
    expect(
      (await post(await moderator(h), `/admin/rule-exceptions/${id}/approve`, { reason: 'Short' }))
        .status,
    ).toBe(400);
  });

  it('concurrent decisions: exactly one wins; a decided request never changes again', async () => {
    const org = await organizer('org_cc');
    await openCompetition(org);
    await publishAndOpen(org);
    const id = (await post(org, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest())).body
      .ruleExceptions[0].id;
    const m = await moderator(h);
    const a = await admin(h);
    const results = await Promise.all([
      post(m, `/admin/rule-exceptions/${id}/approve`, { reason: 'Approved after review' }),
      post(a, `/admin/rule-exceptions/${id}/reject`, { reason: 'Rejected after review' }),
      post(m, `/admin/rule-exceptions/${id}/approve`, { reason: 'Approved after review' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(
      results.filter((r) => r.status === 409).every((r) => r.body.code === 'COMPETITION_STATE'),
    ).toBe(true);
    await h.drainJobs();
    const versions = await h.db.select().from(competitionRuleVersions);
    expect(versions.length).toBe(
      results.find((r) => r.status === 200)!.body.status === 'approved' ? 2 : 1,
    );
    await expect(
      h.db.execute(
        sql`UPDATE rule_exceptions SET status = 'pending', decided_by = NULL, decided_at = NULL, decision_reason = NULL`,
      ),
    ).rejects.toThrow();
    await expect(
      h.db.execute(sql`UPDATE rule_exceptions SET reason = 'rewritten'`),
    ).rejects.toThrow();
    await expect(h.db.execute(sql`DELETE FROM rule_exceptions`)).rejects.toThrow();
  });

  it('an Official workload change needs the owner; the approval then binds the new version', async () => {
    const off = await organizer('org_ow', 'official');
    const c = await openCompetition(off, { isOfficial: true });
    const own = await owner(h);
    await stepUp(own);
    await post(own, `/admin/competitions/${SLUG}/capacity-review/approve`, {
      ruleVersionNo: 1,
      reason: REASON,
    });
    await verifiedUser(h, 'ow_ref');
    await post(off, `/competitions/${SLUG}/staff`, {
      username: 'ow_ref',
      role: 'referee',
      reason: REASON,
    });
    const v = (await get(`/competitions/${SLUG}/manage`, off)).body.version;
    expect((await post(off, `/competitions/${SLUG}/publish`, { version: v })).status).toBe(200);
    h.clock.advance(DAY);
    expect(
      (await post(off, `/competitions/${SLUG}/open-registration`, { version: v + 1 })).status,
    ).toBe(200);

    const id = (await post(off, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest())).body
      .ruleExceptions[0].id;
    const adm = await admin(h);
    const byAdmin = await post(adm, `/admin/rule-exceptions/${id}/approve`, {
      reason: 'Checked the venue',
    });
    expect(byAdmin.body.code).toBe('CAPACITY_REVIEW_REQUIRED');
    // Like the capacity approval itself: a fresh code is required.
    h.clock.advance(6 * 60_000);
    const stale = await post(own, `/admin/rule-exceptions/${id}/approve`, {
      reason: 'Checked the venue',
    });
    expect(stale.status).toBe(403);
    expect(stale.body.code).toBe('STEP_UP_REQUIRED');
    await stepUp(own);
    const byOwner = await post(own, `/admin/rule-exceptions/${id}/approve`, {
      reason: 'Checked the venue',
    });
    expect(byOwner.status, JSON.stringify(byOwner.body)).toBe(200);
    await h.drainJobs();
    const [row] = await h.db.select().from(competitions).where(eq(competitions.id, c.id));
    expect(row).toMatchObject({
      currentRuleVersionNo: 2,
      capacity: 16,
      capacityReview: 'approved',
      capacityReviewedVersionNo: 2,
    });
  });
});

describe('rule-change notices gate the change (regressions)', () => {
  async function approvedChange(withStaff = true) {
    const org = await organizer('org_note');
    const c = await openCompetition(org);
    await publishAndOpen(org);
    if (withStaff) {
      await verifiedUser(h, 'note_ref');
      await post(org, `/competitions/${SLUG}/staff`, {
        username: 'note_ref',
        role: 'referee',
        reason: REASON,
      });
    }
    const id = (await post(org, `/competitions/${SLUG}/rule-exceptions`, exceptionRequest())).body
      .ruleExceptions[0].id;
    const reviewer = await moderator(h);
    const ok = await post(reviewer, `/admin/rule-exceptions/${id}/approve`, {
      reason: 'Venue letter checked',
    });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    return { org, c, id, reviewer };
  }
  const current = async (id: string) =>
    (await h.db.select().from(competitions).where(eq(competitions.id, id)))[0]!
      .currentRuleVersionNo;

  it('a provider failure keeps the old rules; after the last retry the notice fails; a resend recovers', async () => {
    const { c, id, reviewer } = await approvedChange();
    h.mailer.failNext(1000);
    await h.drainJobs();
    expect(await current(c.id)).toBe(1);
    const svc = h.app.get(RuleExceptionService);
    // The queue retries with back-off; simulate the final attempt of each notice.
    const notices = await h.db
      .select()
      .from(ruleExceptionNotices)
      .where(eq(ruleExceptionNotices.exceptionId, id));
    for (const n of notices)
      await svc.sendNotice(n.id, { id: 'final', retryCount: Jobs.ruleNoticeSend.retryLimit });
    expect(await svc.apply(id)).toBe('waiting_for_notices');
    const failedView = (await get('/admin/rule-exceptions', reviewer)).body.items[0];
    expect(failedView.notices).toMatchObject({ failed: 2, accepted: 0 });
    expect(failedView.notices.failures[0].lastError).toMatch(/SMTP unavailable/);
    expect(await current(c.id)).toBe(1);
    // The hourly sweep does not force it either.
    expect(await svc.sweep()).toBe(0);

    h.mailer.failNext(0);
    const resent = await post(reviewer, `/admin/rule-exceptions/${id}/notices/resend`, {
      reason: 'Mail provider is back',
    });
    expect(resent.body.notices).toMatchObject({ queued: 2, failed: 0 });
    await h.drainJobs();
    expect(await current(c.id)).toBe(2);
    const [stored] = await h.db.select().from(ruleExceptions).where(eq(ruleExceptions.id, id));
    expect(stored!.notifiedAt).not.toBeNull();
    expect(stored!.appliedAt!.getTime()).toBeGreaterThanOrEqual(stored!.notifiedAt!.getTime());
  });

  it('a recipient who cannot be reached is waived by a decider with a reason; never by the organizer', async () => {
    const { org, c, id } = await approvedChange();
    await h.db.update(users).set({ status: 'disabled' }).where(eq(users.username, 'note_ref'));
    await h.drainJobs();
    expect(await current(c.id)).toBe(1);
    const failed = await h.db
      .select()
      .from(ruleExceptionNotices)
      .where(eq(ruleExceptionNotices.status, 'failed'));
    expect(failed).toHaveLength(1);
    expect(failed[0]!.lastError).toBe('The account is not active');
    await h.db.execute(
      sql`INSERT INTO user_roles (user_id, role) SELECT id, 'moderator' FROM users WHERE username = 'org_note'`,
    );
    const byOrganizer = await post(
      org,
      `/admin/rule-exceptions/${id}/notices/${failed[0]!.id}/waive`,
      { reason: 'Account disabled by staff' },
    );
    expect(byOrganizer.body.code).toBe('REVIEWER_CONFLICT');
    const adm = await admin(h);
    const waived = await post(adm, `/admin/rule-exceptions/${id}/notices/${failed[0]!.id}/waive`, {
      reason: 'Account disabled by staff',
    });
    expect(waived.status, JSON.stringify(waived.body)).toBe(200);
    await h.drainJobs();
    expect(await current(c.id)).toBe(2);
    expect(await audit(c.id)).toEqual(
      expect.arrayContaining([
        'competition.rule_notice_waived',
        'competition.rule_exception_applied',
      ]),
    );
  });

  it('the new version never takes effect while a notice is only queued', async () => {
    const { c, id } = await approvedChange(false);
    // The apply job runs first: notices are still queued, so nothing changes.
    expect(await h.app.get(RuleExceptionService).apply(id)).toBe('waiting_for_notices');
    expect(await current(c.id)).toBe(1);
    await h.drainJobs();
    expect(await current(c.id)).toBe(2);
  });
});

describe('independent referees (regression)', () => {
  it('an active Official competition cannot lose its last referee; a replacement makes it possible', async () => {
    const off = await organizer('org_refs', 'official');
    await openCompetition(off, { isOfficial: true });
    const own = await owner(h);
    await stepUp(own);
    await post(own, `/admin/competitions/${SLUG}/capacity-review/approve`, {
      ruleVersionNo: 1,
      reason: REASON,
    });
    await verifiedUser(h, 'ref_one');
    await verifiedUser(h, 'ref_two');
    const first = await post(off, `/competitions/${SLUG}/staff`, {
      username: 'ref_one',
      role: 'referee',
      reason: REASON,
    });
    const refOne = first.body.staff.find((s: { username: string }) => s.username === 'ref_one');
    // Before registration opens, the referee may still change.
    const v = (await get(`/competitions/${SLUG}/manage`, off)).body.version;
    await post(off, `/competitions/${SLUG}/publish`, { version: v });
    h.clock.advance(DAY);
    expect(
      (await post(off, `/competitions/${SLUG}/open-registration`, { version: v + 1 })).status,
    ).toBe(200);

    const blocked = await post(off, `/competitions/${SLUG}/staff/${refOne.id}/revoke`, {
      reason: REASON,
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('COMPETITION_STAFF_CONFLICT');
    await rejectsWith(
      h.db.execute(
        sql`UPDATE competition_staff SET revoked_at = now(), revoke_reason = 'direct' WHERE id = ${refOne.id}`,
      ),
      /independent referee/,
    );

    expect(
      (
        await post(off, `/competitions/${SLUG}/staff`, {
          username: 'ref_two',
          role: 'referee',
          reason: REASON,
        })
      ).status,
    ).toBe(201);
    const replaced = await post(off, `/competitions/${SLUG}/staff/${refOne.id}/revoke`, {
      reason: REASON,
    });
    expect(replaced.status, JSON.stringify(replaced.body)).toBe(200);
    expect(replaced.body.staff.map((s: { username: string }) => s.username)).toEqual(['ref_two']);
  });
});
