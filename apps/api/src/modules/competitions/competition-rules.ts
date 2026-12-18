import { createHash } from 'node:crypto';
import {
  CompetitionRules,
  competitionRulesSchema,
  ErrorCode,
  NON_CRITICAL_RULE_FIELDS,
  RANKING_RULESET,
} from '@efp/contracts';
import {
  buildGroupKnockout,
  EngineError,
  OrganizerTier,
  validateCompetitionPlan,
  type PlanValidation,
} from '@efp/competition-engine';
import { AppError } from '../../common/errors/app-error';

export type ParsedRules = ReturnType<typeof competitionRulesSchema.parse>;

/** Adds the fixed, approved ranking ruleset (O-16) to a validated rules document. */
export function withRanking(rules: ParsedRules): CompetitionRules {
  return { ...rules, ranking: RANKING_RULESET };
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>)
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/** SHA-256 of the critical subset (everything but the non-critical fields), canonically ordered. */
export function criticalHash(rules: CompetitionRules): string {
  const critical: Record<string, unknown> = { ...rules };
  for (const k of NON_CRITICAL_RULE_FIELDS) delete critical[k];
  return createHash('sha256').update(canonical(critical)).digest('hex');
}

/**
 * Fingerprint of the workload a rules document implies: capacity, format (legs, groups,
 * qualifiers) and games per clan encounter. A capacity approval is valid only for this exact
 * workload; any change to it needs a new review.
 */
export function workloadKey(rules: CompetitionRules): string {
  return createHash('sha256')
    .update(
      canonical({
        capacity: rules.capacity,
        format: rules.format,
        gamesPerEncounter: rules.gamesPerEncounter,
      }),
    )
    .digest('hex');
}

/** Which caps apply: Official events, otherwise the organizer's tier (Official organizers → Verified). */
export function engineTier(isOfficial: boolean, organizerTier: OrganizerTier): OrganizerTier {
  if (isOfficial) return 'official';
  return organizerTier === 'community' ? 'community' : 'verified';
}

const invalid = (errors: Record<string, string[]>) =>
  new AppError(
    422,
    ErrorCode.COMPETITION_INVALID,
    'The competition configuration is invalid',
    errors,
  );

/**
 * Validates a rules document against its competition with the competition engine (approved caps,
 * group-size cap, projected schedule, crossover) and the rules that tie the two together.
 */
export function validateRules(
  rules: CompetitionRules,
  entryType: 'individual' | 'clan',
  tier: OrganizerTier,
): PlanValidation {
  const errors: Record<string, string[]> = {};
  const add = (path: string, message: string) => (errors[path] ??= []).push(message);
  if (entryType === 'individual' && rules.roster)
    add('rules.roster', 'only clan competitions have a roster');
  if (entryType === 'clan') {
    if (!rules.roster) add('rules.roster', 'a clan competition needs roster limits');
    else if (rules.roster.min < rules.gamesPerEncounter) {
      add('rules.roster.min', 'must be at least the number of games per encounter');
    }
  }
  let result: PlanValidation | null = null;
  try {
    result = validateCompetitionPlan({
      tier,
      entryType,
      capacity: rules.capacity,
      gamesPerEncounter: rules.gamesPerEncounter,
      format:
        rules.format.type === 'groups_knockout'
          ? {
              type: 'groups_knockout',
              groupCount: rules.format.groupCount,
              groupLegs: rules.format.groupLegs,
              qualifiersPerGroup: rules.format.qualifiersPerGroup,
            }
          : rules.format,
    });
    if (rules.format.type === 'groups_knockout') {
      buildGroupKnockout({
        groupCount: rules.format.groupCount,
        qualifiersPerGroup: rules.format.qualifiersPerGroup,
        ...(rules.format.crossoverSeedOrder ? { seedOrder: rules.format.crossoverSeedOrder } : {}),
      });
    }
  } catch (err) {
    if (!(err instanceof EngineError)) throw err;
    for (const issue of err.issues) {
      const path =
        issue.path === 'capacity'
          ? 'rules.capacity'
          : `rules.${issue.path.replace(/^seedOrder/, 'format.crossoverSeedOrder')}`;
      add(path, issue.message);
    }
  }
  if (Object.keys(errors).length > 0 || !result) throw invalid(errors);
  return result;
}

/** Checks the registration window and roster lock against the rules. */
export function validateSchedule(
  entryType: 'individual' | 'clan',
  rules: CompetitionRules,
  opensAt: Date,
  closesAt: Date,
  rosterLockAt: Date | null,
  checkInOpensAt: Date | null = null,
  checkInClosesAt: Date | null = null,
  confirmedCount = 0,
): void {
  const errors: Record<string, string[]> = {};
  const add = (path: string, message: string) => (errors[path] ??= []).push(message);
  if (!(opensAt < closesAt)) add('registrationClosesAt', 'must be after registration opens');
  if (rules.capacity < confirmedCount) {
    // Never below the entries already confirmed (P03-04): nobody loses a confirmed place this way.
    add('rules.capacity', `cannot be below the ${confirmedCount} confirmed entries`);
  }
  if (rules.entryCheckIn) {
    if (!checkInOpensAt || !checkInClosesAt) {
      add('entryCheckInOpensAt', 'the rules ask for check-in: publish its window');
    } else {
      if (checkInOpensAt < closesAt)
        add('entryCheckInOpensAt', 'must be at or after registration closes');
      if (!(checkInOpensAt < checkInClosesAt))
        add('entryCheckInClosesAt', 'must be after check-in opens');
    }
  } else if (checkInOpensAt || checkInClosesAt) {
    add('entryCheckInOpensAt', 'the rules have no check-in');
  }
  if (entryType === 'individual' && rosterLockAt)
    add('rosterLockAt', 'only clan competitions have a roster lock');
  if (entryType === 'clan' && rules.roster) {
    if (rules.roster.lock === 'scheduled') {
      if (!rosterLockAt) add('rosterLockAt', 'the rules say the roster locks at a published time');
      else if (rosterLockAt < closesAt)
        add('rosterLockAt', 'must be at or after registration closes');
    } else if (rosterLockAt) {
      add('rosterLockAt', 'the rules lock the roster when registration closes');
    }
  }
  if (Object.keys(errors).length > 0) throw invalid(errors);
}

/** Top-level critical fields whose value differs between two rules documents. */
export function changedCriticalFields(before: CompetitionRules, after: CompetitionRules): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys]
    .filter((k) => !(NON_CRITICAL_RULE_FIELDS as readonly string[]).includes(k))
    .filter(
      (k) =>
        canonical((before as Record<string, unknown>)[k] ?? null) !==
        canonical((after as Record<string, unknown>)[k] ?? null),
    )
    .sort();
}
