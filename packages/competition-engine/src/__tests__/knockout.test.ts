import { describe, expect, it } from 'vitest';
import { EngineError } from '../errors';
import { buildSingleElimination, knockoutProgress, seedOrder } from '../knockout';
import { RAND_A, RAND_B, deepFreeze, ids } from './helpers';

const seededEntries = (n: number) => ids(n).map((id, i) => ({ id, seed: i + 1 }));

describe('seed order', () => {
  it('places seeds so 1 and 2 meet only in the final', () => {
    expect(seedOrder(2)).toEqual([1, 2]);
    expect(seedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(seedOrder(16)).toEqual([1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11]);
  });
  it('refuses a size that is not a power of two', () => {
    expect(() => seedOrder(12)).toThrow(EngineError);
  });
});

describe('single elimination: 13 entries (plan §8.1)', () => {
  const b = buildSingleElimination(deepFreeze({ entries: seededEntries(13), randomness: RAND_A }));

  it('has a bracket of 16, three byes and twelve played fixtures', () => {
    expect(b.size).toBe(16);
    expect(b.rounds).toBe(4);
    expect(b.byes).toBe(3);
    expect(b.playedFixtures).toBe(12);
    expect(b.fixtures.filter((f) => f.kind === 'bye')).toHaveLength(3);
  });

  it('gives the byes to seeds 1, 2 and 3, and pairs the rest by seed', () => {
    const r1 = b.fixtures.filter((f) => f.round === 1);
    const show = (s: (typeof r1)[number]['home']) => (s.type === 'entry' ? s.entryId : s.type);
    expect(r1.map((f) => `${f.kind}:${show(f.home)}-${show(f.away)}`)).toEqual([
      'bye:E01-bye',
      'played:E08-E09',
      'played:E04-E13',
      'played:E05-E12',
      'bye:E02-bye',
      'played:E07-E10',
      'bye:E03-bye',
      'played:E06-E11',
    ]);
    expect(b.fixtures.filter((f) => f.round === 2).map((f) => f.key)).toEqual([
      'R2-M1',
      'R2-M2',
      'R2-M3',
      'R2-M4',
    ]);
  });

  it('a disputed fixture holds back only the fixture it feeds', () => {
    // Every round-1 fixture is decided except E05 v E12 (R1-M4), which is disputed.
    const results = {
      'R1-M2': { winner: 'E08' },
      'R1-M3': { winner: 'E04' },
      'R1-M6': { winner: 'E07' },
      'R1-M8': { winner: 'E06' },
    };
    const p = knockoutProgress({ fixtures: b.fixtures, results });
    expect(p['R1-M1']).toEqual({ state: 'bye', entryId: 'E01' });
    expect(p['R1-M4']).toEqual({ state: 'ready', home: 'E05', away: 'E12' });
    expect(p['R2-M1']).toEqual({ state: 'ready', home: 'E01', away: 'E08' });
    expect(p['R2-M2']).toEqual({ state: 'awaiting_sources', home: 'E04' });
    expect(p['R2-M3']).toEqual({ state: 'ready', home: 'E02', away: 'E07' });
    expect(p['R2-M4']).toEqual({ state: 'ready', home: 'E03', away: 'E06' });
    expect(p['R4-M1']).toEqual({ state: 'awaiting_sources' });
  });

  it('refuses a result for a fixture whose sides are not known, or naming an outsider', () => {
    expect(() =>
      knockoutProgress({ fixtures: b.fixtures, results: { 'R2-M2': { winner: 'E04' } } }),
    ).toThrow(EngineError);
    expect(() =>
      knockoutProgress({ fixtures: b.fixtures, results: { 'R1-M2': { winner: 'E01' } } }),
    ).toThrow(EngineError);
    expect(() =>
      knockoutProgress({ fixtures: b.fixtures, results: { 'R1-M1': { winner: 'E01' } } }),
    ).toThrow(EngineError);
    expect(() =>
      knockoutProgress({ fixtures: b.fixtures, results: { nope: { winner: 'E01' } } }),
    ).toThrow(EngineError);
  });

  it('plays to a champion with entries − 1 decided fixtures', () => {
    const results: Record<string, { winner: string }> = {};
    for (;;) {
      const p = knockoutProgress({ fixtures: b.fixtures, results });
      const ready = Object.entries(p).filter(([, s]) => s.state === 'ready');
      if (ready.length === 0) break;
      for (const [key, s] of ready)
        if (s.state === 'ready') results[key] = { winner: s.home < s.away ? s.home : s.away };
    }
    expect(Object.keys(results)).toHaveLength(12);
    const final = knockoutProgress({ fixtures: b.fixtures, results })['R4-M1'];
    expect(final).toMatchObject({ state: 'decided', winner: 'E01' });
  });
});

describe('single elimination: sizes 2 to 64', () => {
  it('always has size − n byes, n − 1 played fixtures, and never two byes together', () => {
    for (let n = 2; n <= 64; n++) {
      const b = buildSingleElimination({
        entries: ids(n).map((id) => ({ id })),
        randomness: RAND_A,
      });
      expect(b.byes).toBe(b.size - n);
      expect(b.playedFixtures).toBe(n - 1);
      const r1 = b.fixtures.filter((f) => f.round === 1);
      expect(r1).toHaveLength(b.size / 2);
      const appearing = r1.flatMap((f) => [f.home, f.away]).filter((s) => s.type === 'entry');
      expect(appearing).toHaveLength(n);
      expect(r1.every((f) => f.home.type === 'entry')).toBe(true);
    }
  });
});

describe('unseeded byes and reproducibility', () => {
  it('with no seeds, the draw decides who holds the bye positions', () => {
    const entries = ids(13).map((id) => ({ id }));
    const a = buildSingleElimination({ entries, randomness: RAND_A });
    const byeHolders = (x: typeof a) =>
      x.fixtures
        .filter((f) => f.kind === 'bye')
        .map((f) => (f.home.type === 'entry' ? f.home.entryId : ''))
        .sort();
    expect(byeHolders(a)).toHaveLength(3);
    // The bye positions are seed numbers 1..3, here held by drawn entries.
    for (const id of byeHolders(a)) expect(a.seedNumbers[id]).toBeLessThanOrEqual(3);
    expect(buildSingleElimination({ entries: [...entries].reverse(), randomness: RAND_A })).toEqual(
      a,
    );
    expect(byeHolders(buildSingleElimination({ entries, randomness: RAND_B }))).not.toEqual(
      byeHolders(a),
    );
  });

  it('seeded entries keep their numbers; with fewer seeds than byes, drawn entries take the rest', () => {
    const entries = [{ id: 'TOP', seed: 1 }, ...ids(12).map((id) => ({ id }))];
    const b = buildSingleElimination({ entries, randomness: RAND_A });
    expect(b.seedNumbers['TOP']).toBe(1);
    const holders = b.fixtures
      .filter((f) => f.kind === 'bye')
      .map((f) => (f.home.type === 'entry' ? f.home.entryId : ''));
    expect(holders).toContain('TOP');
    expect(holders).toHaveLength(3);
  });

  it('identical inputs give identical outputs', () => {
    const input = { entries: seededEntries(9), randomness: RAND_A };
    expect(buildSingleElimination(input)).toEqual(buildSingleElimination(input));
  });
});

describe('invalid configurations are refused clearly', () => {
  const reasons = (f: () => unknown) => {
    try {
      f();
    } catch (e) {
      return (e as EngineError).issues.map((i) => i.code);
    }
    return [];
  };
  it('fewer than two entries, duplicates, broken seeds, bad randomness', () => {
    expect(
      reasons(() => buildSingleElimination({ entries: [{ id: 'A' }], randomness: RAND_A })),
    ).toContain('not_enough_entries');
    expect(
      reasons(() =>
        buildSingleElimination({ entries: [{ id: 'A' }, { id: 'A' }], randomness: RAND_A }),
      ),
    ).toContain('duplicate_entry');
    expect(
      reasons(() =>
        buildSingleElimination({
          entries: [
            { id: 'A', seed: 1 },
            { id: 'B', seed: 3 },
          ],
          randomness: RAND_A,
        }),
      ),
    ).toContain('invalid_seed');
    expect(
      reasons(() =>
        buildSingleElimination({ entries: seededEntries(4), randomness: { hex: 'x' } }),
      ),
    ).toContain('invalid_randomness');
  });
});
