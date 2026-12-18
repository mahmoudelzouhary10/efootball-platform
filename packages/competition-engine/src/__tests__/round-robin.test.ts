import { describe, expect, it } from 'vitest';
import { EngineError } from '../errors';
import { buildRoundRobin } from '../round-robin';
import { deepFreeze, ids } from './helpers';

const pairKey = (a: string, b: string) => [a, b].sort().join('-');

describe('round robin: five entries (plan §8.2)', () => {
  const s = buildRoundRobin(deepFreeze({ entries: ['A', 'B', 'C', 'D', 'E'], legs: 1 as const }));

  it('has ten distinct single-leg fixtures in five rounds, one rest per entry', () => {
    expect(s.fixtures).toHaveLength(10);
    expect(new Set(s.fixtures.map((f) => pairKey(f.home, f.away))).size).toBe(10);
    expect(s.rounds).toHaveLength(5);
    expect(s.rounds.map((r) => r.rest).sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('matches the published table', () => {
    expect(
      s.rounds.map(
        (r) => `${r.fixtures.map((f) => `${f.home}-${f.away}`).join(' ')} | rest ${r.rest}`,
      ),
    ).toEqual([
      'E-B C-D | rest A',
      'E-A B-C | rest D',
      'D-A C-E | rest B',
      'A-C B-D | rest E',
      'A-B D-E | rest C',
    ]);
  });

  it('gives every entry two home and two away fixtures', () => {
    for (const id of ['A', 'B', 'C', 'D', 'E']) {
      expect(s.fixtures.filter((f) => f.home === id)).toHaveLength(2);
      expect(s.fixtures.filter((f) => f.away === id)).toHaveLength(2);
    }
  });
});

describe('round robin invariants, 2 to 20 entries, one and two legs', () => {
  for (let m = 2; m <= 20; m++) {
    it(`${m} entries`, () => {
      const entries = ids(m);
      for (const legs of [1, 2] as const) {
        const s = buildRoundRobin({ entries, legs });
        const perLeg = (m * (m - 1)) / 2;
        expect(s.fixtures).toHaveLength(perLeg * legs);
        expect(s.rounds).toHaveLength((m % 2 === 1 ? m : m - 1) * legs);
        // Every pair meets once per leg; the second leg swaps home and away.
        const counts = new Map<string, number>();
        for (const f of s.fixtures)
          counts.set(pairKey(f.home, f.away), (counts.get(pairKey(f.home, f.away)) ?? 0) + 1);
        expect([...counts.values()].every((c) => c === legs)).toBe(true);
        expect(counts.size).toBe(perLeg);
        if (legs === 2) {
          const leg1 = s.fixtures.filter((f) => f.leg === 1);
          const leg2 = s.fixtures.filter((f) => f.leg === 2);
          leg1.forEach((f, i) => expect([leg2[i]!.home, leg2[i]!.away]).toEqual([f.away, f.home]));
        }
        for (const r of s.rounds) {
          const playing = r.fixtures.flatMap((f) => [f.home, f.away]);
          expect(new Set(playing).size).toBe(playing.length);
          expect(r.rest === null).toBe(m % 2 === 0);
          if (r.rest) expect(playing).not.toContain(r.rest);
        }
        if (m % 2 === 1) {
          const rests = s.rounds.map((r) => r.rest!);
          for (const id of entries) expect(rests.filter((x) => x === id)).toHaveLength(legs);
        }
        // Balanced totals: at most one apart in a single leg (equal when m is odd), equal over two.
        for (const id of entries) {
          const home = s.fixtures.filter((f) => f.home === id).length;
          const away = s.fixtures.filter((f) => f.away === id).length;
          if (legs === 2 || m % 2 === 1) expect(home).toBe(away);
          else expect(Math.abs(home - away)).toBeLessThanOrEqual(1);
        }
      }
    });
  }
});

describe('round robin refusals and stability', () => {
  it('refuses fewer than two entries, duplicates and other legs', () => {
    expect(() => buildRoundRobin({ entries: ['A'], legs: 1 })).toThrow(EngineError);
    expect(() => buildRoundRobin({ entries: ['A', 'A'], legs: 1 })).toThrow(EngineError);
    expect(() => buildRoundRobin({ entries: ['A', 'B'], legs: 3 as 1 })).toThrow(EngineError);
  });
  it('is stable for identical inputs', () => {
    const input = { entries: ids(7), legs: 2 as const };
    expect(buildRoundRobin(input)).toEqual(buildRoundRobin(input));
  });
});
