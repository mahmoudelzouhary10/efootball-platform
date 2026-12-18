import { describe, expect, it } from 'vitest';
import { EngineError } from '../errors';
import { PlannedGame, PlayoffInput, resolveKnockoutContest, resolvePlayoff } from '../playoff';
import { DrawRandomness } from '../random';
import { RAND_A, RAND_B, deepFreeze, lcg } from './helpers';

/** Plays a playoff to the end, deciding each planned game with `decide`. */
function playOut(input: Omit<PlayoffInput, 'games'>, decide: (g: PlannedGame) => string) {
  const games: Record<string, string> = {};
  const played: PlannedGame[] = [];
  for (let step = 0; step < 50; step++) {
    const out = resolvePlayoff({ ...input, games });
    if (out.status === 'complete') return { out, played, games };
    for (const g of out.games) {
      games[g.id] = decide(g);
      played.push(g);
    }
  }
  throw new Error('playoff did not finish');
}

function contestOut(
  entries: string[],
  places: number,
  randomness: DrawRandomness,
  decide: (g: PlannedGame) => string,
) {
  const games: Record<string, string> = {};
  const rounds: PlannedGame[][] = [];
  for (let step = 0; step < 20; step++) {
    const out = resolveKnockoutContest({ entries, places, games, randomness });
    if (out.status === 'complete') return { out, rounds, games };
    rounds.push([...out.games]);
    for (const g of out.games) games[g.id] = decide(g);
  }
  throw new Error('contest did not finish');
}

/** `wins[x]` lists whom x beats; used to script results. */
const beats = (wins: Record<string, string[]>) => (g: PlannedGame) =>
  (wins[g.home] ?? []).includes(g.away) ? g.home : g.away;

const placing = (blocks: readonly { entries: readonly string[]; class: string }[]) =>
  blocks.map((b) => `${b.entries.join('/')}:${b.class}`);

const loserOf = (g: PlannedGame, winner: string) => (g.home === winner ? g.away : g.home);

describe('two tied entries', () => {
  it('play one decisive fixture', () => {
    expect(
      resolvePlayoff({ entries: ['B', 'A'], classes: ['q', 'out'], games: {}, randomness: RAND_A }),
    ).toEqual({
      status: 'pending',
      games: [{ id: 'po/d:A~B', kind: 'decider', round: 1, home: 'A', away: 'B' }],
    });
    const done = resolvePlayoff({
      entries: ['A', 'B'],
      classes: ['q', 'out'],
      games: { 'po/d:A~B': 'B' },
      randomness: RAND_A,
    });
    expect(done.status === 'complete' && placing(done.blocks)).toEqual(['B:q', 'A:out']);
  });

  it('share the rank when both places have the same class', () => {
    expect(
      resolvePlayoff({
        entries: ['A', 'B'],
        classes: ['out', 'out'],
        games: {},
        randomness: RAND_A,
      }),
    ).toEqual({
      status: 'complete',
      blocks: [{ start: 0, entries: ['A', 'B'], class: 'out' }],
    });
  });
});

describe("the owner's cases (plan §8.9)", () => {
  it('1. four tied for two places: D beats A, B and C and qualifies; only A, B and C continue', () => {
    const input = deepFreeze({
      entries: ['A', 'B', 'C', 'D'],
      classes: ['q', 'q', 'out', 'out'],
      randomness: RAND_A,
    });
    const r1 = resolvePlayoff({ ...input, games: {} });
    expect(r1.status === 'pending' && r1.games.map((g) => g.id)).toEqual([
      'po/ml1:A~B',
      'po/ml1:A~C',
      'po/ml1:A~D',
      'po/ml1:B~C',
      'po/ml1:B~D',
      'po/ml1:C~D',
    ]);
    const games: Record<string, string> = {};
    const round1 = beats({ D: ['A', 'B', 'C'], A: ['B'], B: ['C'], C: ['A'] });
    if (r1.status === 'pending') for (const g of r1.games) games[g.id] = round1(g);

    const r2 = resolvePlayoff({ ...input, games });
    expect(r2.status === 'pending' && r2.games.map((g) => g.id)).toEqual([
      'po/p1/ml2:A~B',
      'po/p1/ml2:A~C',
      'po/p1/ml2:B~C',
    ]);
    // A wins the second mini-league outright and takes the remaining place.
    const round2 = beats({ A: ['B', 'C'], B: ['C'] });
    if (r2.status === 'pending') for (const g of r2.games) games[g.id] = round2(g);
    const done = resolvePlayoff({ ...input, games });
    // B beat C in the second round too, so they are ranked; both are out either way.
    expect(done.status === 'complete' && placing(done.blocks)).toEqual([
      'D:q',
      'A:q',
      'B:out',
      'C:out',
    ]);
  });

  it('2. three still tied for two places after the limit: two play, the winner qualifies, the loser plays the third', () => {
    const cycle = beats({ A: ['B'], B: ['C'], C: ['A'] });
    const r = playOut(
      { entries: ['A', 'B', 'C'], classes: ['q', 'q', 'out'], randomness: RAND_A },
      (g) => (g.kind === 'mini_league' ? cycle(g) : g.home),
    );
    expect(r.played.filter((g) => g.kind === 'mini_league').map((g) => g.round)).toEqual([
      1, 1, 1, 2, 2, 2,
    ]);
    const [first, second] = r.played.filter((g) => g.kind === 'knockout') as [
      PlannedGame,
      PlannedGame,
    ];
    expect(r.played.filter((g) => g.kind === 'knockout')).toHaveLength(2);
    // The draw paired two of them (with this randomness: B v C); the third sat out.
    const sitter = ['A', 'B', 'C'].find((x) => x !== first.home && x !== first.away)!;
    const firstWinner = r.games[first.id]!;
    // The first game's loser plays the one who sat out, for the remaining place.
    expect([second.home, second.away].sort()).toEqual([loserOf(first, firstWinner), sitter].sort());
    const qualified = [firstWinner, r.games[second.id]!].sort();
    expect(
      r.out.status === 'complete' &&
        r.out.blocks.filter((b) => b.class === 'q').flatMap((b) => b.entries),
    ).toEqual(qualified);
  });

  it('2b. when seed order matters, the two qualifiers then play for it', () => {
    const cycle = beats({ A: ['B'], B: ['C'], C: ['A'] });
    const r = playOut(
      { entries: ['A', 'B', 'C'], classes: ['seed-1', 'seed-2', 'out'], randomness: RAND_A },
      (g) => (g.kind === 'mini_league' ? cycle(g) : g.away),
    );
    expect(r.played.map((g) => g.kind)).toEqual([
      'mini_league',
      'mini_league',
      'mini_league',
      'mini_league',
      'mini_league',
      'mini_league',
      'knockout',
      'knockout',
      'decider',
    ]);
    expect(r.out.status === 'complete' && r.out.blocks.map((b) => b.class)).toEqual([
      'seed-1',
      'seed-2',
      'out',
    ]);
  });

  it('3. four still tied for three places in the knockout: both semifinal winners advance, losers play for third', () => {
    const r = contestOut(['A', 'B', 'C', 'D'], 3, RAND_A, (g) => g.home);
    expect(r.rounds.map((round) => round.length)).toEqual([2, 1]);
    const [semi1, semi2] = r.rounds[0] as [PlannedGame, PlannedGame];
    const [third] = r.rounds[1] as [PlannedGame];
    const semiWinners = [r.games[semi1.id]!, r.games[semi2.id]!];
    const semiLosers = [loserOf(semi1, semiWinners[0]!), loserOf(semi2, semiWinners[1]!)];
    expect([third.home, third.away].sort()).toEqual(semiLosers.sort());
    expect(r.out.status === 'complete' && r.out.in).toEqual(
      [...semiWinners, r.games[third.id]!].sort(),
    );
  });

  it('4. the ranking example: A ahead of B on their meeting (see standings tests)', () => {
    // Covered in standings.test.ts ("the owner's example"); kept here so all four cases are listed.
    expect(true).toBe(true);
  });
});

describe('limits and fairness', () => {
  it('the mini-league repeats once at most; the limit is not reset when the subset shrinks', () => {
    // A clear; B, C, D cyclic in both rounds → the knockout, never a third mini-league.
    const cyc = (g: PlannedGame) =>
      g.home === 'A' || g.away === 'A' ? 'A' : beats({ B: ['C'], C: ['D'], D: ['B'] })(g);
    const r = playOut(
      { entries: ['A', 'B', 'C', 'D'], classes: ['q', 'q', 'out', 'out'], randomness: RAND_A },
      (g) => (g.kind === 'mini_league' ? cyc(g) : g.home),
    );
    const rounds = r.played.filter((g) => g.kind === 'mini_league').map((g) => g.round);
    expect(Math.max(...rounds)).toBe(2);
    expect(
      r.played
        .filter((g) => g.round === 2 && g.kind === 'mini_league')
        .some((g) => g.home === 'A' || g.away === 'A'),
    ).toBe(false);
    expect(r.played.filter((g) => g.kind === 'knockout').length).toBeGreaterThan(0);
    expect(r.out.status === 'complete' && r.out.blocks[0]).toEqual({
      start: 0,
      entries: ['A'],
      class: 'q',
    });
  });

  it('five or more go straight to the knockout', () => {
    const r = playOut(
      {
        entries: ['A', 'B', 'C', 'D', 'E'],
        classes: ['q', 'q', 'out', 'out', 'out'],
        randomness: RAND_A,
      },
      (g) => g.home,
    );
    expect(r.played.some((g) => g.kind === 'mini_league')).toBe(false);
    expect(r.played[0]!.kind).toBe('knockout');
  });

  it('nobody takes or loses a contested place without playing (2–9 entries, every place count, random results)', () => {
    const rnd = lcg(7);
    for (let n = 2; n <= 9; n++) {
      for (let k = 1; k < n; k++) {
        for (let trial = 0; trial < 5; trial++) {
          const entries = Array.from({ length: n }, (_, i) => `T${i}`);
          const randomness = { hex: (trial + 1).toString(16).padStart(2, '0').repeat(32) };
          const r = playOut(
            { entries, classes: entries.map((_, i) => (i < k ? 'in' : 'out')), randomness },
            (g) => (rnd() < 0.5 ? g.home : g.away),
          );
          if (r.out.status !== 'complete') throw new Error('not complete');
          expect(
            r.out.blocks.filter((b) => b.class === 'in').flatMap((b) => b.entries),
          ).toHaveLength(k);
          for (const id of entries)
            expect(r.played.some((g) => g.home === id || g.away === id)).toBe(true);
          // The knockout on its own: every entry plays at least one game in it, and the one sitting
          // out of a round always plays again later (it is never placed by sitting out).
          const c = contestOut(entries, k, randomness, (g) => (rnd() < 0.5 ? g.home : g.away));
          if (c.out.status !== 'complete') throw new Error('not complete');
          const lastRoundPlayed = new Map<string, number>();
          c.rounds.forEach((round, i) =>
            round.forEach((g) => (lastRoundPlayed.set(g.home, i), lastRoundPlayed.set(g.away, i))),
          );
          for (const id of entries) expect(lastRoundPlayed.has(id)).toBe(true);
          c.rounds.forEach((round, i) => {
            if (i === 0) {
              const playing = new Set(round.flatMap((g) => [g.home, g.away]));
              const sitters = entries.filter((id) => !playing.has(id));
              expect(sitters.length).toBe(n % 2);
              for (const id of sitters) expect(lastRoundPlayed.get(id)!).toBeGreaterThan(0);
            }
          });
        }
      }
    }
  });

  it('is reproducible; the randomness changes only the pairings', () => {
    const base = {
      entries: ['A', 'B', 'C', 'D', 'E', 'F'],
      classes: ['q', 'q', 'q', 'out', 'out', 'out'],
    };
    const a = resolvePlayoff({ ...base, games: {}, randomness: RAND_A });
    expect(
      resolvePlayoff({
        ...base,
        entries: [...base.entries].reverse(),
        games: {},
        randomness: RAND_A,
      }),
    ).toEqual(a);
    const b = resolvePlayoff({ ...base, games: {}, randomness: RAND_B });
    expect(a.status === 'pending' && a.games).toHaveLength(3);
    expect(b.status === 'pending' && b.games).toHaveLength(3);
    expect(a).not.toEqual(b);
  });

  it('refuses a winner who did not play, a game that is not in the playoff, and bad classes or places', () => {
    expect(() =>
      resolvePlayoff({
        entries: ['A', 'B'],
        classes: ['q', 'out'],
        games: { 'po/d:A~B': 'C' },
        randomness: RAND_A,
      }),
    ).toThrow(EngineError);
    expect(() =>
      resolvePlayoff({
        entries: ['A', 'B'],
        classes: ['q', 'out'],
        games: { other: 'A' },
        randomness: RAND_A,
      }),
    ).toThrow(EngineError);
    expect(() =>
      resolvePlayoff({ entries: ['A', 'B'], classes: ['q'], games: {}, randomness: RAND_A }),
    ).toThrow(EngineError);
    expect(() =>
      resolveKnockoutContest({ entries: ['A', 'B'], places: 2, games: {}, randomness: RAND_A }),
    ).toThrow(EngineError);
  });
});
