import type { CompetitionRules, RuleExceptionItem } from '@efp/contracts';
import { alias } from 'drizzle-orm/pg-core';
import { desc, eq, inArray, SQL } from 'drizzle-orm';
import type { DbExecutor } from '../../db/db.module';
import { competitions, ruleExceptionNotices, ruleExceptions, users } from '../../db/schema';

const requester = alias(users, 'requester');
const decider = alias(users, 'decider');

/** Rule exceptions with their competition and the usernames involved, newest first. */
export async function listRuleExceptions(
  executor: DbExecutor,
  where: SQL | undefined,
  limit = 100,
): Promise<RuleExceptionItem[]> {
  const rows = await executor
    .select({
      e: ruleExceptions,
      slug: competitions.slug,
      name: competitions.name,
      status: competitions.status,
      requestedBy: requester.username,
      decidedBy: decider.username,
    })
    .from(ruleExceptions)
    .innerJoin(competitions, eq(competitions.id, ruleExceptions.competitionId))
    .leftJoin(requester, eq(requester.id, ruleExceptions.requestedBy))
    .leftJoin(decider, eq(decider.id, ruleExceptions.decidedBy))
    .where(where)
    .orderBy(desc(ruleExceptions.createdAt))
    .limit(limit);
  const notices = rows.length
    ? await executor
        .select({ n: ruleExceptionNotices, username: users.username })
        .from(ruleExceptionNotices)
        .innerJoin(users, eq(users.id, ruleExceptionNotices.userId))
        .where(
          inArray(
            ruleExceptionNotices.exceptionId,
            rows.map((r) => r.e.id),
          ),
        )
    : [];
  const summary = (id: string) => {
    const mine = notices.filter((x) => x.n.exceptionId === id);
    const count = (s: string) => mine.filter((x) => x.n.status === s).length;
    return {
      queued: count('queued'),
      accepted: count('accepted'),
      failed: count('failed'),
      waived: count('waived'),
      failures: mine
        .filter((x) => x.n.status === 'failed')
        .map((x) => ({
          id: x.n.id,
          username: x.username,
          attempts: x.n.attempts,
          lastError: x.n.lastError,
        })),
    };
  };
  return rows.map(({ e, ...r }) => ({
    id: e.id,
    competition: { slug: r.slug, name: r.name, status: r.status },
    status: e.status,
    fromVersion: e.fromVersion,
    toVersion: e.toVersion,
    changedFields: e.changedFields,
    changelog: e.changelog,
    reason: e.reason,
    affectedRounds: e.affected,
    affectedParticipants: e.affectedParticipants,
    entrantsAtRequest: e.entrantsAtRequest,
    requestedBy: r.requestedBy,
    createdAt: e.createdAt.toISOString(),
    decidedBy: r.decidedBy,
    decidedAt: e.decidedAt?.toISOString() ?? null,
    decisionReason: e.decisionReason,
    notifiedAt: e.notifiedAt?.toISOString() ?? null,
    appliedAt: e.appliedAt?.toISOString() ?? null,
    proposedRules: e.proposedRules as unknown as CompetitionRules,
    notices: summary(e.id),
  }));
}
