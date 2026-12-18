import { describe, expect, it } from 'vitest';
import { EngineError } from '../errors';
import { allocateGroups, buildGroupKnockout, buildGroupStage } from '../groups';
import { Slot, knockoutProgress } from '../knockout';
import { RAND_A, RAND_B, deepFreeze, ids } from './helpers';

const label = (s: Slot) =>
  s.type === 'group_rank'
    ? `${'ABCDEFGH'[s.group - 1]}${s.rank}`
    : s.type === 'entry'
      ? s.entryId
      : s.type;

describe('group allocation', () => {
  it('snake: seeds spread A→D then D→A; sizes differ by at most one', () => {
    const entries = ids(14).map((id, i) => (i < 8 ? { id, seed: i + 1 } : { id }));
    const groups = allocateGroups(
      deepFreeze({ entries, groupCount: 4, method: 'snake' as const, randomness: RAND_A }),
    );
    expect(groups.map((g) => g.entries.slice(0, 2))).toEqual([
      ['E01', 'E08'],
      ['E02', 'E07'],
      ['E03', 'E06'],
      ['E04', 'E05'],
    ]);
    const sizes = groups.map((g) => g.entries.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(groups.flatMap((g) => g.entries).sort()).toEqual(ids(14));
  });

  it('pot draw is reproducible and depends on the randomness', () => {
    const entries = ids(16).map((id) => ({ id }));
    const a = allocateGroups({ entries, groupCount: 4, method: 'pot_draw', randomness: RAND_A });
    expect(
      allocateGroups({
        entries: [...entries].reverse(),
        groupCount: 4,
        method: 'pot_draw',
        randomness: RAND_A,
      }),
    ).toEqual(a);
    expect(
      allocateGroups({ entries, groupCount: 4, method: 'pot_draw', randomness: RAND_B }),
    ).not.toEqual(a);
  });

  it('refuses a group of more than 8 (the approved cap) and too few entries', () => {
    expect(() =>
      allocateGroups({
        entries: ids(17).map((id) => ({ id })),
        groupCount: 2,
        method: 'snake',
        randomness: RAND_A,
      }),
    ).toThrow(/cap is 8/);
    expect(() =>
      allocateGroups({
        entries: ids(16).map((id) => ({ id })),
        groupCount: 2,
        method: 'snake',
        randomness: RAND_A,
      }),
    ).not.toThrow();
    expect(() =>
      allocateGroups({
        entries: ids(5).map((id) => ({ id })),
        groupCount: 3,
        method: 'snake',
        randomness: RAND_A,
      }),
    ).toThrow(EngineError);
  });

  it('builds a round robin per group with group-prefixed keys', () => {
    const groups = allocateGroups({
      entries: ids(8).map((id) => ({ id })),
      groupCount: 2,
      method: 'snake',
      randomness: RAND_A,
    });
    const stage = buildGroupStage(groups, 1);
    expect(stage.groups.map((g) => g.schedule.fixtures.length)).toEqual([6, 6]);
    expect(stage.groups[1]!.schedule.fixtures[0]!.key.startsWith('GB-')).toBe(true);
  });
});

describe('group crossover', () => {
  it('two groups, top two: A1 v B2 and B1 v A2', () => {
    const k = buildGroupKnockout({ groupCount: 2, qualifiersPerGroup: 2 });
    expect(
      k.fixtures.filter((f) => f.round === 1).map((f) => `${label(f.home)} v ${label(f.away)}`),
    ).toEqual(['A1 v B2', 'B1 v A2']);
  });

  it('four groups, top two: winners meet runners-up of other groups', () => {
    const k = buildGroupKnockout({ groupCount: 4, qualifiersPerGroup: 2 });
    expect(
      k.fixtures.filter((f) => f.round === 1).map((f) => `${label(f.home)} v ${label(f.away)}`),
    ).toEqual(['A1 v D2', 'D1 v A2', 'B1 v C2', 'C1 v B2']);
  });

  it('refuses a default that pairs one group in the first round; accepts a published order', () => {
    expect(() => buildGroupKnockout({ groupCount: 3, qualifiersPerGroup: 2 })).toThrow(
      /C1 would meet C2/,
    );
    const k = buildGroupKnockout({
      groupCount: 3,
      qualifiersPerGroup: 2,
      seedOrder: [
        { group: 1, rank: 1 },
        { group: 2, rank: 1 },
        { group: 3, rank: 1 },
        { group: 2, rank: 2 },
        { group: 3, rank: 2 },
        { group: 1, rank: 2 },
      ],
    });
    expect(k.byes).toBe(2);
    expect(
      k.fixtures
        .filter((f) => f.round === 1)
        .map((f) => `${f.kind}:${label(f.home)}-${label(f.away)}`),
    ).toEqual(['bye:A1-bye', 'played:B2-C2', 'bye:B1-bye', 'played:C1-A2']);
  });

  it('refuses an explicit order that misses or repeats a place', () => {
    expect(() =>
      buildGroupKnockout({
        groupCount: 2,
        qualifiersPerGroup: 1,
        seedOrder: [
          { group: 1, rank: 1 },
          { group: 1, rank: 1 },
        ],
      }),
    ).toThrow(EngineError);
  });

  it('a group still incomplete holds back only its own knockout slots', () => {
    const k = buildGroupKnockout({ groupCount: 2, qualifiersPerGroup: 2 });
    // Group A complete; group B has an unresolved fixture, so B1 and B2 are not known yet.
    const p = knockoutProgress({
      fixtures: k.fixtures,
      results: {},
      groupRanks: { '1:1': 'A-first', '1:2': 'A-second' },
    });
    expect(p['R1-M1']).toEqual({ state: 'awaiting_sources', home: 'A-first' });
    expect(p['R1-M2']).toEqual({ state: 'awaiting_sources', away: 'A-second' });
    const q = knockoutProgress({
      fixtures: k.fixtures,
      results: {},
      groupRanks: { '1:1': 'A-first', '1:2': 'A-second', '2:1': 'B-first', '2:2': 'B-second' },
    });
    expect(q['R1-M1']).toEqual({ state: 'ready', home: 'A-first', away: 'B-second' });
  });
});
