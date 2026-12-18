import { EngineIssue, throwIfAny } from './errors';
import { MAX_GROUP_SIZE } from './groups';
import { EntryType } from './standings';
import { nextPowerOfTwo } from './util';

export type OrganizerTier = 'community' | 'verified' | 'official';

export type FormatPlan =
  | { readonly type: 'single_elimination' }
  | { readonly type: 'round_robin'; readonly legs: 1 | 2 }
  | {
      readonly type: 'groups_knockout';
      readonly groupCount: number;
      readonly groupLegs: 1 | 2;
      readonly qualifiersPerGroup: number;
    };

export interface CompetitionPlan {
  readonly tier: OrganizerTier;
  readonly entryType: EntryType;
  /** Maximum confirmed entries. One clan uses one place. */
  readonly capacity: number;
  /** Individual games in one clan encounter (1 for individual competitions). */
  readonly gamesPerEncounter: number;
  readonly format: FormatPlan;
}

export interface TierCaps {
  /** Single elimination, or groups followed by knockout. */
  readonly knockout: { readonly individual: number; readonly clan: number };
  /** A standalone round robin, either entry type. */
  readonly roundRobin: number;
}

/**
 * Pilot caps approved on 18 Dec 2026: operating limits pending load tests. Configurable (pass
 * another table), and counted on confirmed entries only. Official events are not capped here; they
 * stay under the owner's control and always need an explicit capacity review.
 */
export const PILOT_CAPS: Readonly<Record<'community' | 'verified', TierCaps>> = {
  community: { knockout: { individual: 64, clan: 16 }, roundRobin: 16 },
  verified: { knockout: { individual: 256, clan: 64 }, roundRobin: 32 },
};

export const MAX_GAMES_PER_ENCOUNTER = 9;

export interface StageProjection {
  readonly stage: 'knockout' | 'league' | 'groups';
  readonly entries: number;
  readonly rounds: number;
  /** Fixtures that will be played (byes and rests excluded). */
  readonly fixtures: number;
  readonly byes: number;
  /** For groups: the size of each group. */
  readonly groupSizes?: readonly number[];
}

export interface ScheduleProjection {
  readonly stages: readonly StageProjection[];
  readonly rounds: number;
  readonly fixtures: number;
  /**
   * Individual games: fixtures × games per encounter. Excludes any knockout decider game, whose
   * participants are still a pending decision (O-12, P06).
   */
  readonly games: number;
  /** The most fixtures any one entry can play. */
  readonly maxFixturesPerEntry: number;
}

export interface PlanValidation {
  readonly projection: ScheduleProjection;
  /** `required`: the owner must approve capacity before publishing (every Official event). */
  readonly capacityReview: 'not_needed' | 'required';
}

const knockoutProjection = (n: number): StageProjection => {
  const size = nextPowerOfTwo(n);
  return {
    stage: 'knockout',
    entries: n,
    rounds: Math.log2(size),
    fixtures: n - 1,
    byes: size - n,
  };
};

const leagueRounds = (n: number, legs: number) => (n % 2 === 1 ? n : n - 1) * legs;
const leagueFixtures = (n: number, legs: number) => ((n * (n - 1)) / 2) * legs;

/**
 * Validates a competition before it is published: entry type, encounter size, format, the approved
 * caps for the organizer's tier, the group-size cap, and the projected schedule. Every problem is
 * reported at once; nothing is adjusted silently.
 */
export function validateCompetitionPlan(
  plan: CompetitionPlan,
  caps: Readonly<Record<'community' | 'verified', TierCaps>> = PILOT_CAPS,
): PlanValidation {
  const issues: EngineIssue[] = [];
  const add = (code: EngineIssue['code'], path: string, message: string) =>
    issues.push({ code, path, message });

  if (!['community', 'verified', 'official'].includes(plan.tier))
    add('invalid_value', 'tier', 'must be community, verified or official');
  if (plan.entryType !== 'individual' && plan.entryType !== 'clan')
    add('invalid_value', 'entryType', 'must be individual or clan');
  if (!Number.isInteger(plan.capacity) || plan.capacity < 2)
    add('invalid_value', 'capacity', 'must be a whole number, at least 2');
  if (plan.entryType === 'individual' && plan.gamesPerEncounter !== 1) {
    add('invalid_value', 'gamesPerEncounter', 'must be 1 for individual competitions');
  }
  if (
    plan.entryType === 'clan' &&
    (!Number.isInteger(plan.gamesPerEncounter) ||
      plan.gamesPerEncounter < 1 ||
      plan.gamesPerEncounter > MAX_GAMES_PER_ENCOUNTER)
  ) {
    add('invalid_value', 'gamesPerEncounter', `must be 1 to ${MAX_GAMES_PER_ENCOUNTER}`);
  }

  const f = plan.format;
  const n = plan.capacity;
  const stages: StageProjection[] = [];
  let maxFixturesPerEntry = 0;

  switch (f?.type) {
    case 'single_elimination': {
      if (Number.isInteger(n) && n >= 2) {
        const k = knockoutProjection(n);
        stages.push(k);
        maxFixturesPerEntry = k.rounds;
      }
      break;
    }
    case 'round_robin': {
      if (f.legs !== 1 && f.legs !== 2) add('invalid_value', 'format.legs', 'must be 1 or 2');
      else if (Number.isInteger(n) && n >= 2) {
        stages.push({
          stage: 'league',
          entries: n,
          rounds: leagueRounds(n, f.legs),
          fixtures: leagueFixtures(n, f.legs),
          byes: 0,
        });
        maxFixturesPerEntry = (n - 1) * f.legs;
      }
      break;
    }
    case 'groups_knockout': {
      const g = f.groupCount;
      const q = f.qualifiersPerGroup;
      if (f.groupLegs !== 1 && f.groupLegs !== 2)
        add('invalid_value', 'format.groupLegs', 'must be 1 or 2');
      if (!Number.isInteger(g) || g < 2)
        add('invalid_value', 'format.groupCount', 'must be a whole number, at least 2');
      if (!Number.isInteger(q) || q < 1)
        add('invalid_value', 'format.qualifiersPerGroup', 'must be a whole number, at least 1');
      if (issues.length === 0 && Number.isInteger(n) && n >= 2) {
        const base = Math.floor(n / g);
        const sizes = Array.from({ length: g }, (_, i) => base + (i < n % g ? 1 : 0));
        if (sizes[0]! > MAX_GROUP_SIZE) {
          add(
            'group_too_large',
            'format.groupCount',
            `groups would hold up to ${sizes[0]} entries; the cap is ${MAX_GROUP_SIZE}`,
          );
        }
        if (base < q + 1) {
          add(
            'not_enough_entries',
            'capacity',
            `every group needs more than ${q} entries (the smallest would have ${base})`,
          );
        }
        if (issues.length === 0) {
          const legs = f.groupLegs;
          stages.push({
            stage: 'groups',
            entries: n,
            rounds: Math.max(...sizes.map((s) => leagueRounds(s, legs))),
            fixtures: sizes.reduce((t, s) => t + leagueFixtures(s, legs), 0),
            byes: 0,
            groupSizes: sizes,
          });
          const k = knockoutProjection(g * q);
          stages.push(k);
          maxFixturesPerEntry = (sizes[0]! - 1) * legs + k.rounds;
        }
      }
      break;
    }
    default:
      add(
        'invalid_value',
        'format.type',
        'must be single_elimination, round_robin or groups_knockout',
      );
  }

  // Caps (Official is never capped here, only flagged for the owner's review).
  if ((plan.tier === 'community' || plan.tier === 'verified') && Number.isInteger(n)) {
    const tierCaps = caps[plan.tier];
    const cap =
      f?.type === 'round_robin'
        ? tierCaps.roundRobin
        : plan.entryType === 'clan'
          ? tierCaps.knockout.clan
          : tierCaps.knockout.individual;
    if (n > cap) {
      add(
        'cap_exceeded',
        'capacity',
        `${plan.tier} ${f?.type === 'round_robin' ? 'round robin' : 'knockout or groups'} allows ${cap} ${plan.entryType === 'clan' && f?.type !== 'round_robin' ? 'clans' : 'entries'}; ${n} asked`,
      );
    }
  }

  throwIfAny(issues);
  const fixtures = stages.reduce((t, s) => t + s.fixtures, 0);
  return {
    projection: {
      stages,
      rounds: stages.reduce((t, s) => t + s.rounds, 0),
      fixtures,
      games: fixtures * plan.gamesPerEncounter,
      maxFixturesPerEntry,
    },
    capacityReview: plan.tier === 'official' ? 'required' : 'not_needed',
  };
}
