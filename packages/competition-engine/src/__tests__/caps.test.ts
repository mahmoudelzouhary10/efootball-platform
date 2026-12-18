import { describe, expect, it } from 'vitest';
import { CompetitionPlan, PILOT_CAPS, validateCompetitionPlan } from '../caps';
import { EngineError } from '../errors';
import { deepFreeze } from './helpers';

const codes = (plan: CompetitionPlan) => {
  try {
    validateCompetitionPlan(plan);
    return [];
  } catch (e) {
    if (!(e instanceof EngineError)) throw e;
    return e.issues.map((i) => i.code);
  }
};

const se = { type: 'single_elimination' } as const;
const gk = (groupCount: number, qualifiersPerGroup = 2) =>
  ({ type: 'groups_knockout', groupCount, groupLegs: 1, qualifiersPerGroup }) as const;
const rr = { type: 'round_robin', legs: 1 } as const;

describe('approved pilot caps (18 Dec 2026), at and past each boundary', () => {
  const cases: [string, CompetitionPlan, boolean][] = [
    [
      'community knockout, 64 individuals',
      {
        tier: 'community',
        entryType: 'individual',
        capacity: 64,
        gamesPerEncounter: 1,
        format: se,
      },
      true,
    ],
    [
      'community knockout, 65 individuals',
      {
        tier: 'community',
        entryType: 'individual',
        capacity: 65,
        gamesPerEncounter: 1,
        format: se,
      },
      false,
    ],
    [
      'community knockout, 16 clans',
      { tier: 'community', entryType: 'clan', capacity: 16, gamesPerEncounter: 5, format: se },
      true,
    ],
    [
      'community knockout, 17 clans',
      { tier: 'community', entryType: 'clan', capacity: 17, gamesPerEncounter: 5, format: se },
      false,
    ],
    [
      'verified knockout, 256 individuals',
      {
        tier: 'verified',
        entryType: 'individual',
        capacity: 256,
        gamesPerEncounter: 1,
        format: se,
      },
      true,
    ],
    [
      'verified knockout, 257 individuals',
      {
        tier: 'verified',
        entryType: 'individual',
        capacity: 257,
        gamesPerEncounter: 1,
        format: se,
      },
      false,
    ],
    [
      'verified knockout, 64 clans',
      { tier: 'verified', entryType: 'clan', capacity: 64, gamesPerEncounter: 5, format: se },
      true,
    ],
    [
      'verified knockout, 65 clans',
      { tier: 'verified', entryType: 'clan', capacity: 65, gamesPerEncounter: 5, format: se },
      false,
    ],
    [
      'community groups, 64 individuals in 8 groups',
      {
        tier: 'community',
        entryType: 'individual',
        capacity: 64,
        gamesPerEncounter: 1,
        format: gk(8),
      },
      true,
    ],
    [
      'community groups, 17 clans',
      { tier: 'community', entryType: 'clan', capacity: 17, gamesPerEncounter: 3, format: gk(4) },
      false,
    ],
    [
      'community round robin, 16',
      {
        tier: 'community',
        entryType: 'individual',
        capacity: 16,
        gamesPerEncounter: 1,
        format: rr,
      },
      true,
    ],
    [
      'community round robin, 17',
      {
        tier: 'community',
        entryType: 'individual',
        capacity: 17,
        gamesPerEncounter: 1,
        format: rr,
      },
      false,
    ],
    [
      'community round robin, 16 clans',
      { tier: 'community', entryType: 'clan', capacity: 16, gamesPerEncounter: 5, format: rr },
      true,
    ],
    [
      'verified round robin, 32',
      { tier: 'verified', entryType: 'clan', capacity: 32, gamesPerEncounter: 5, format: rr },
      true,
    ],
    [
      'verified round robin, 33',
      { tier: 'verified', entryType: 'individual', capacity: 33, gamesPerEncounter: 1, format: rr },
      false,
    ],
  ];
  for (const [name, plan, ok] of cases) {
    it(`${name}: ${ok ? 'allowed' : 'refused'}`, () => {
      if (ok) expect(codes(plan)).toEqual([]);
      else expect(codes(plan)).toEqual(['cap_exceeded']);
    });
  }

  it('a group within a multi-stage competition holds at most 8, for every tier', () => {
    for (const tier of ['community', 'verified', 'official'] as const) {
      expect(
        codes({ tier, entryType: 'individual', capacity: 32, gamesPerEncounter: 1, format: gk(4) }),
      ).toEqual([]);
      expect(
        codes({ tier, entryType: 'individual', capacity: 33, gamesPerEncounter: 1, format: gk(4) }),
      ).toContain('group_too_large');
    }
  });

  it('Official events are never refused for size, and always need the owner’s capacity review', () => {
    const big = validateCompetitionPlan({
      tier: 'official',
      entryType: 'individual',
      capacity: 512,
      gamesPerEncounter: 1,
      format: se,
    });
    expect(big.capacityReview).toBe('required');
    const small = validateCompetitionPlan({
      tier: 'official',
      entryType: 'clan',
      capacity: 8,
      gamesPerEncounter: 5,
      format: se,
    });
    expect(small.capacityReview).toBe('required');
    expect(
      validateCompetitionPlan({
        tier: 'community',
        entryType: 'clan',
        capacity: 8,
        gamesPerEncounter: 5,
        format: se,
      }).capacityReview,
    ).toBe('not_needed');
  });

  it('the caps are configuration, not constants baked in', () => {
    const tighter = {
      ...PILOT_CAPS,
      community: { knockout: { individual: 8, clan: 4 }, roundRobin: 6 },
    };
    expect(() =>
      validateCompetitionPlan(
        {
          tier: 'community',
          entryType: 'individual',
          capacity: 9,
          gamesPerEncounter: 1,
          format: se,
        },
        tighter,
      ),
    ).toThrow(/allows 8/);
  });
});

describe('projected schedule', () => {
  it('13-entry knockout: 4 rounds, 12 fixtures, 3 byes', () => {
    const v = validateCompetitionPlan(
      deepFreeze({
        tier: 'community',
        entryType: 'individual',
        capacity: 13,
        gamesPerEncounter: 1,
        format: se,
      }),
    );
    expect(v.projection).toEqual({
      stages: [{ stage: 'knockout', entries: 13, rounds: 4, fixtures: 12, byes: 3 }],
      rounds: 4,
      fixtures: 12,
      games: 12,
      maxFixturesPerEntry: 4,
    });
  });

  it('5-entry double-leg league of clans with five games per encounter', () => {
    const v = validateCompetitionPlan({
      tier: 'community',
      entryType: 'clan',
      capacity: 5,
      gamesPerEncounter: 5,
      format: { type: 'round_robin', legs: 2 },
    });
    expect(v.projection).toMatchObject({
      rounds: 10,
      fixtures: 20,
      games: 100,
      maxFixturesPerEntry: 8,
    });
  });

  it('16 entries in 4 groups, top two into a knockout of 8', () => {
    const v = validateCompetitionPlan({
      tier: 'community',
      entryType: 'individual',
      capacity: 16,
      gamesPerEncounter: 1,
      format: gk(4),
    });
    expect(v.projection.stages).toEqual([
      { stage: 'groups', entries: 16, rounds: 3, fixtures: 24, byes: 0, groupSizes: [4, 4, 4, 4] },
      { stage: 'knockout', entries: 8, rounds: 3, fixtures: 7, byes: 0 },
    ]);
    expect(v.projection).toMatchObject({
      rounds: 6,
      fixtures: 31,
      games: 31,
      maxFixturesPerEntry: 6,
    });
  });

  it('uneven groups: 14 entries in 4 groups are 4, 4, 3, 3', () => {
    const v = validateCompetitionPlan({
      tier: 'community',
      entryType: 'individual',
      capacity: 14,
      gamesPerEncounter: 1,
      format: gk(4),
    });
    expect(v.projection.stages[0]).toMatchObject({
      groupSizes: [4, 4, 3, 3],
      fixtures: 18,
      rounds: 3,
    });
  });
});

describe('invalid configurations are refused with every problem listed', () => {
  it('several issues at once', () => {
    expect(
      codes({
        tier: 'community',
        entryType: 'individual',
        capacity: 1,
        gamesPerEncounter: 3,
        format: { type: 'round_robin', legs: 3 as 1 },
      }),
    ).toEqual(['invalid_value', 'invalid_value', 'invalid_value']);
  });

  it('clan encounter size, groups too small for their qualifiers, unknown format and tier', () => {
    expect(
      codes({
        tier: 'community',
        entryType: 'clan',
        capacity: 8,
        gamesPerEncounter: 0,
        format: se,
      }),
    ).toEqual(['invalid_value']);
    expect(
      codes({
        tier: 'community',
        entryType: 'clan',
        capacity: 8,
        gamesPerEncounter: 10,
        format: se,
      }),
    ).toEqual(['invalid_value']);
    expect(
      codes({
        tier: 'community',
        entryType: 'individual',
        capacity: 8,
        gamesPerEncounter: 1,
        format: gk(4, 2),
      }),
    ).toEqual(['not_enough_entries']);
    expect(
      codes({
        tier: 'community',
        entryType: 'individual',
        capacity: 8,
        gamesPerEncounter: 1,
        format: { type: 'swiss' } as never,
      }),
    ).toEqual(['invalid_value']);
    expect(
      codes({
        tier: 'gold' as never,
        entryType: 'individual',
        capacity: 8,
        gamesPerEncounter: 1,
        format: se,
      }),
    ).toEqual(['invalid_value']);
  });
});
