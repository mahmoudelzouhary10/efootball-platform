import { fail, throwIfAny } from './errors';
import { checkIds } from './util';

export interface LeagueFixture {
  /** Stable key: `<prefix>L<leg>-R<round>-M<index>`. */
  readonly key: string;
  readonly leg: number;
  readonly round: number;
  readonly home: string;
  readonly away: string;
}

export interface LeagueRound {
  /** Rounds are numbered across both legs: leg 2 continues after leg 1. */
  readonly round: number;
  readonly leg: number;
  readonly fixtures: readonly LeagueFixture[];
  /** With an odd count, one entry rests each round. A rest is not a fixture and not a win. */
  readonly rest: string | null;
}

export interface RoundRobinInput {
  /** Entries in draw-position order (position 1 first). */
  readonly entries: readonly string[];
  readonly legs: 1 | 2;
  /** Prefix for fixture keys, for example `G1-` inside a group. */
  readonly keyPrefix?: string;
}

export interface RoundRobinSchedule {
  readonly rounds: readonly LeagueRound[];
  readonly fixtures: readonly LeagueFixture[];
}

/**
 * Who is at home, by a rule on draw positions, independent of the round:
 * - odd count m: p hosts q when (q − p) mod m is in 1..(m−1)/2, so everyone hosts exactly (m−1)/2;
 * - even count: the odd rule among positions 0..m−2, and the last position hosts the odd positions.
 * Every entry's home and away totals differ by at most one in a leg (they are equal when the count
 * is odd), and are equal over two legs. Strict alternation is not required.
 */
function homeOf(p: number, q: number, m: number): number {
  const odd = (a: number, b: number, mod: number) =>
    (((b - a) % mod) + mod) % mod <= (mod - 1) / 2 ? a : b;
  if (m % 2 === 1) return odd(p, q, m);
  const last = m - 1;
  if (p === last || q === last) {
    const other = p === last ? q : p;
    return other % 2 === 1 ? last : other;
  }
  return odd(p, q, m - 1);
}

/** Round robin by the circle method (one position fixed, the others rotate). */
export function buildRoundRobin(input: RoundRobinInput): RoundRobinSchedule {
  throwIfAny(checkIds(input.entries, 'entries', 2));
  if (input.legs !== 1 && input.legs !== 2) fail('invalid_value', 'legs', 'must be 1 or 2');
  const prefix = input.keyPrefix ?? '';
  const m = input.entries.length;
  const REST = -1;
  let ring: number[] = [...Array(m).keys()];
  if (m % 2 === 1) ring.push(REST);
  const n = ring.length;

  const firstLeg: { pairs: [number, number][]; rest: number | null }[] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [number, number][] = [];
    let rest: number | null = null;
    for (let i = 0; i < n / 2; i++) {
      const a = ring[i]!;
      const b = ring[n - 1 - i]!;
      if (a === REST) rest = b;
      else if (b === REST) rest = a;
      else pairs.push([a, b]);
    }
    firstLeg.push({ pairs, rest });
    ring = [ring[0]!, ring[n - 1]!, ...ring.slice(1, n - 1)];
  }

  const rounds: LeagueRound[] = [];
  const fixtures: LeagueFixture[] = [];
  for (let leg = 1; leg <= input.legs; leg++) {
    firstLeg.forEach(({ pairs, rest }, r) => {
      const round = (leg - 1) * firstLeg.length + r + 1;
      const list = pairs.map(([a, b], i) => {
        const h = homeOf(a, b, m);
        const [home, away] = h === a ? [a, b] : [b, a];
        const [hh, aa] = leg === 1 ? [home, away] : [away, home];
        return {
          key: `${prefix}L${leg}-R${round}-M${i + 1}`,
          leg,
          round,
          home: input.entries[hh]!,
          away: input.entries[aa]!,
        };
      });
      fixtures.push(...list);
      rounds.push({
        round,
        leg,
        fixtures: list,
        rest: rest === null ? null : input.entries[rest]!,
      });
    });
  }
  return { rounds, fixtures };
}
