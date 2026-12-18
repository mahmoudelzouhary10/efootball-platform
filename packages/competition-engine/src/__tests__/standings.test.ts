import { describe, expect, it } from 'vitest';
import { EngineError } from '../errors';
import { StandingsFixture, computeStandings } from '../standings';
import { deepFreeze } from './helpers';

let n = 0;
const fin = (
  home: string,
  away: string,
  h: number,
  a: number,
  footballGoals?: { home: number; away: number },
): StandingsFixture => ({
  key: `F${++n}`,
  home,
  away,
  status: 'final',
  result: footballGoals ? { home: h, away: a, footballGoals } : { home: h, away: a },
});

const order = (r: ReturnType<typeof computeStandings>) =>
  r.rows.map((x) => `${x.position}${x.tied ? '=' : ''} ${x.entryId}`);

describe('ranking order (O-16)', () => {
  it("the owner's example: A ahead of B on their meeting although B scored more (plan §8.3)", () => {
    const r = computeStandings(
      deepFreeze({
        entryType: 'individual' as const,
        entries: ['A', 'B', 'C', 'D'],
        fixtures: [
          fin('A', 'B', 1, 0),
          fin('B', 'C', 3, 2),
          fin('C', 'A', 1, 0),
          fin('A', 'D', 5, 0),
          fin('B', 'D', 5, 0),
          fin('C', 'D', 3, 0),
        ],
      }),
    );
    expect(order(r)).toEqual(['1 A', '2 B', '3 C', '4 D']);
    const a = r.rows.find((x) => x.entryId === 'A')!;
    const b = r.rows.find((x) => x.entryId === 'B')!;
    expect([a.points, a.difference, a.for]).toEqual([6, 5, 6]);
    expect([b.points, b.difference, b.for]).toEqual([6, 5, 8]);
    expect(r.complete).toBe(true);
    expect(r.ties).toEqual([]);
  });

  it('3 / 1 / 0, and head-to-head separates two', () => {
    const r = computeStandings({
      entryType: 'individual',
      entries: ['A', 'B', 'C'],
      fixtures: [
        fin('A', 'B', 0, 1),
        fin('A', 'C', 4, 0),
        fin('B', 'C', 0, 0),
        fin('C', 'A', 0, 0),
        fin('C', 'B', 2, 1),
        fin('B', 'A', 0, 3),
      ],
    });
    // A: W L D W? → A–B 0–1 (L), A–C 4–0 (W), C–A 0–0 (D), B–A 0–3 (W) = 7. B: W, D, L, L = 4. C: L, D, D, W = 5.
    expect(r.rows.map((x) => [x.entryId, x.points])).toEqual([
      ['A', 7],
      ['C', 5],
      ['B', 4],
    ]);
  });

  it('head-to-head restarts only when the set shrinks', () => {
    // A, B, C all on 6 with a head-to-head cycle; difference splits off C; then A and B restart at
    // head-to-head (B beat A) before goals scored (A scored more).
    const r = computeStandings({
      entryType: 'individual',
      entries: ['A', 'B', 'C', 'D'],
      fixtures: [
        fin('B', 'A', 1, 0),
        fin('A', 'C', 1, 0),
        fin('C', 'B', 1, 0),
        fin('A', 'D', 9, 4),
        fin('B', 'D', 5, 0),
        fin('C', 'D', 2, 0),
      ],
    });
    expect(order(r)).toEqual(['1 B', '2 A', '3 C', '4 D']);
  });

  it('clans: individual games decide; football goals are never read', () => {
    // X and Y level on points. X has the better games difference; Y has far more football goals.
    const r = computeStandings({
      entryType: 'clan',
      entries: ['X', 'Y', 'Z'],
      fixtures: [
        fin('X', 'Z', 4, 1, { home: 5, away: 4 }),
        fin('Y', 'Z', 3, 2, { home: 20, away: 1 }),
        fin('X', 'Y', 2, 2, { home: 0, away: 9 }),
      ],
    });
    expect(order(r)).toEqual(['1 X', '2 Y', '3 Z']);
    expect(r.rows[0]).toMatchObject({ entryId: 'X', drawn: 1, points: 4, for: 6, against: 3 });
  });

  it('a level clan encounter is a draw worth one point each', () => {
    const r = computeStandings({
      entryType: 'clan',
      entries: ['X', 'Y'],
      fixtures: [fin('X', 'Y', 2, 2)],
    });
    expect(r.rows.map((x) => x.points)).toEqual([1, 1]);
    expect(r.ties).toHaveLength(1);
  });
});

describe('incomplete, void and tied tables', () => {
  it('a pending fixture keeps the table provisional and creates no playoff', () => {
    const r = computeStandings({
      entryType: 'individual',
      entries: ['A', 'B', 'C'],
      positionClasses: ['q', 'out', 'out'],
      fixtures: [
        fin('A', 'B', 1, 1),
        { key: 'P', home: 'A', away: 'C', status: 'pending' },
        fin('B', 'C', 0, 0),
      ],
    });
    expect(r.complete).toBe(false);
    expect(r.playoffsNeeded).toEqual([]);
  });

  it('a void fixture gives nobody anything and no longer holds the group open', () => {
    const r = computeStandings({
      entryType: 'individual',
      entries: ['A', 'B', 'C'],
      fixtures: [
        fin('A', 'B', 2, 0),
        { key: 'V', home: 'A', away: 'C', status: 'void' },
        fin('B', 'C', 1, 0),
      ],
    });
    expect(r.complete).toBe(true);
    expect(r.rows.map((x) => [x.entryId, x.played, x.points])).toEqual([
      ['A', 1, 3],
      ['B', 2, 3],
      ['C', 1, 0],
    ]);
  });

  it('a tie inside one class is shared; across classes it needs a playoff', () => {
    const fixtures = [
      fin('A', 'B', 1, 1),
      fin('C', 'D', 1, 1),
      fin('A', 'C', 1, 1),
      fin('B', 'D', 1, 1),
      fin('A', 'D', 1, 1),
      fin('B', 'C', 1, 1),
    ];
    const shared = computeStandings({
      entryType: 'individual',
      entries: ['A', 'B', 'C', 'D'],
      fixtures,
      positionClasses: ['out', 'out', 'out', 'out'],
    });
    expect(shared.ties[0]).toMatchObject({ start: 1, consequential: false });
    expect(shared.playoffsNeeded).toEqual([]);
    expect(order(shared)).toEqual(['1= A', '1= B', '1= C', '1= D']);
    const cut = computeStandings({
      entryType: 'individual',
      entries: ['A', 'B', 'C', 'D'],
      fixtures,
      positionClasses: ['q', 'q', 'out', 'out'],
    });
    expect(cut.playoffsNeeded).toEqual([
      {
        start: 1,
        entries: ['A', 'B', 'C', 'D'],
        classes: ['q', 'q', 'out', 'out'],
        consequential: true,
      },
    ]);
  });

  it('refuses bad results, unknown entries and missing classes', () => {
    expect(() =>
      computeStandings({
        entryType: 'individual',
        entries: ['A', 'B'],
        fixtures: [{ key: 'x', home: 'A', away: 'B', status: 'final' }],
      }),
    ).toThrow(EngineError);
    expect(() =>
      computeStandings({
        entryType: 'individual',
        entries: ['A', 'B'],
        fixtures: [fin('A', 'Q', 1, 0)],
      }),
    ).toThrow(EngineError);
    expect(() =>
      computeStandings({
        entryType: 'individual',
        entries: ['A', 'B'],
        fixtures: [fin('A', 'B', -1, 0)],
      }),
    ).toThrow(EngineError);
    expect(() =>
      computeStandings({
        entryType: 'individual',
        entries: ['A', 'B'],
        fixtures: [
          { key: 'p', home: 'A', away: 'B', status: 'pending', result: { home: 1, away: 0 } },
        ],
      }),
    ).toThrow(EngineError);
    expect(() =>
      computeStandings({
        entryType: 'individual',
        entries: ['A', 'B'],
        fixtures: [],
        positionClasses: ['q'],
      }),
    ).toThrow(EngineError);
  });
});
