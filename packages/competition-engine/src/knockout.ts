import { EngineIssue, fail, throwIfAny } from './errors';
import { DrawRandomness, assertRandomness, shuffle } from './random';
import { checkIds, nextPowerOfTwo } from './util';

/** Where a knockout slot's entry comes from. */
export type Slot =
  | { readonly type: 'entry'; readonly entryId: string }
  | { readonly type: 'bye' }
  | { readonly type: 'winner'; readonly of: string }
  | { readonly type: 'group_rank'; readonly group: number; readonly rank: number };

export interface KnockoutFixture {
  /** Stable key, `R<round>-M<index>`, both 1-based. */
  readonly key: string;
  readonly round: number;
  readonly index: number;
  /** `bye`: one entry moves on with no game, score, win or rating. */
  readonly kind: 'played' | 'bye';
  readonly home: Slot;
  readonly away: Slot;
}

export interface KnockoutBracket {
  readonly size: number;
  readonly rounds: number;
  readonly byes: number;
  /** Fixtures that will actually be played: entries − 1. */
  readonly playedFixtures: number;
  readonly fixtures: readonly KnockoutFixture[];
}

export interface SingleEliminationInput {
  /** `seed` 1..s for seeded entries (consecutive, unique); the rest are drawn. */
  readonly entries: readonly { readonly id: string; readonly seed?: number }[];
  readonly randomness: DrawRandomness;
}

export interface SingleEliminationResult extends KnockoutBracket {
  /** Seed number each entry holds in the bracket (seeded, then drawn). */
  readonly seedNumbers: Readonly<Record<string, number>>;
}

/**
 * Standard bracket order: seed numbers by first-round position, so that seeds 1 and 2 can only
 * meet in the final. 16 → 1,16,8,9,4,13,5,12,2,15,7,10,3,14,6,11.
 */
export function seedOrder(size: number): number[] {
  if (!Number.isInteger(size) || size < 2 || nextPowerOfTwo(size) !== size) {
    fail('invalid_value', 'size', 'must be a power of two, at least 2');
  }
  let order = [1, 2];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

/**
 * Builds a bracket from slots listed by seed number (index 0 = seed 1). Byes are the missing seed
 * numbers at the bottom, so they fall to the top seed numbers.
 */
export function bracketFromSeeds(slotsBySeed: readonly Slot[]): KnockoutBracket {
  const n = slotsBySeed.length;
  const size = nextPowerOfTwo(Math.max(n, 2));
  const order = seedOrder(size);
  const fixtures: KnockoutFixture[] = [];
  const firstRound = size / 2;
  for (let i = 0; i < firstRound; i++) {
    const a = order[2 * i]!;
    const b = order[2 * i + 1]!;
    const home = a <= n ? slotsBySeed[a - 1]! : ({ type: 'bye' } as const);
    const away = b <= n ? slotsBySeed[b - 1]! : ({ type: 'bye' } as const);
    // n > size / 2, so two byes never meet.
    const kind = home.type === 'bye' || away.type === 'bye' ? 'bye' : 'played';
    fixtures.push({
      key: `R1-M${i + 1}`,
      round: 1,
      index: i + 1,
      kind,
      home: home.type === 'bye' ? away : home,
      away: home.type === 'bye' ? home : away,
    });
  }
  const rounds = Math.log2(size);
  for (let r = 2; r <= rounds; r++) {
    const count = size / 2 ** r;
    for (let i = 0; i < count; i++) {
      fixtures.push({
        key: `R${r}-M${i + 1}`,
        round: r,
        index: i + 1,
        kind: 'played',
        home: { type: 'winner', of: `R${r - 1}-M${2 * i + 1}` },
        away: { type: 'winner', of: `R${r - 1}-M${2 * i + 2}` },
      });
    }
  }
  return {
    size,
    rounds,
    byes: size - n,
    playedFixtures: fixtures.filter((f) => f.kind === 'played').length,
    fixtures,
  };
}

/**
 * Single elimination with byes. Seeded entries keep their seed numbers; unseeded entries are drawn
 * (with the explicit randomness) into the remaining seed numbers. When there are more byes than
 * seeds, the draw decides which unseeded entries hold the bye positions ("unseeded byes").
 */
export function buildSingleElimination(input: SingleEliminationInput): SingleEliminationResult {
  assertRandomness(input.randomness);
  const ids = (input.entries ?? []).map((e) => e.id);
  const issues: EngineIssue[] = checkIds(ids, 'entries', 2);
  const seeded = input.entries.filter((e) => e.seed !== undefined);
  const seeds = seeded.map((e) => e.seed!).sort((a, b) => a - b);
  if (seeds.some((s, i) => s !== i + 1)) {
    issues.push({
      code: 'invalid_seed',
      path: 'entries',
      message: 'seeds must be the unique whole numbers 1..s',
    });
  }
  throwIfAny(issues);

  const bySeed = [...seeded].sort((a, b) => a.seed! - b.seed!).map((e) => e.id);
  const unseeded = input.entries.filter((e) => e.seed === undefined).map((e) => e.id);
  const drawn = shuffle(unseeded, input.randomness, 'single-elimination/unseeded');
  const order = [...bySeed, ...drawn];
  const seedNumbers: Record<string, number> = {};
  order.forEach((id, i) => (seedNumbers[id] = i + 1));
  const bracket = bracketFromSeeds(order.map((entryId) => ({ type: 'entry', entryId }) as const));
  return { ...bracket, seedNumbers };
}

export type FixtureState =
  | { readonly state: 'bye'; readonly entryId: string }
  | { readonly state: 'awaiting_sources'; readonly home?: string; readonly away?: string }
  | { readonly state: 'ready'; readonly home: string; readonly away: string }
  | {
      readonly state: 'decided';
      readonly home: string;
      readonly away: string;
      readonly winner: string;
    };

export interface KnockoutProgressInput {
  readonly fixtures: readonly KnockoutFixture[];
  /** Authoritative finalized results only: the winner of each decided fixture. */
  readonly results: Readonly<Record<string, { readonly winner: string }>>;
  /** Resolved group places, `"<group>:<rank>"` → entry id, only for complete groups. */
  readonly groupRanks?: Readonly<Record<string, string>>;
}

/**
 * Who plays whom, given the finalized results so far. A fixture without a result holds back only
 * the fixtures fed by it; every other branch keeps going. A result for a fixture whose two sides
 * are not both known, or naming someone who is not playing, is refused.
 */
export function knockoutProgress(input: KnockoutProgressInput): Record<string, FixtureState> {
  const state: Record<string, FixtureState> = {};
  const known = new Set(input.fixtures.map((f) => f.key));
  for (const key of Object.keys(input.results)) {
    if (!known.has(key)) fail('invalid_result', `results.${key}`, 'no such fixture');
  }
  const winnerOf = (key: string): string | undefined => {
    const s = state[key];
    if (!s) return undefined;
    if (s.state === 'bye') return s.entryId;
    if (s.state === 'decided') return s.winner;
    return undefined;
  };
  const sideOf = (slot: Slot): string | undefined => {
    switch (slot.type) {
      case 'entry':
        return slot.entryId;
      case 'winner':
        return winnerOf(slot.of);
      case 'group_rank':
        return input.groupRanks?.[`${slot.group}:${slot.rank}`];
      case 'bye':
        return undefined;
    }
  };
  const ordered = [...input.fixtures].sort((a, b) => a.round - b.round || a.index - b.index);
  for (const f of ordered) {
    const result = input.results[f.key];
    if (f.kind === 'bye') {
      if (result) fail('invalid_result', `results.${f.key}`, 'a bye has no result');
      const id = sideOf(f.home);
      state[f.key] = id ? { state: 'bye', entryId: id } : { state: 'awaiting_sources' };
      continue;
    }
    const home = sideOf(f.home);
    const away = sideOf(f.away);
    if (!home || !away) {
      if (result) fail('invalid_result', `results.${f.key}`, 'both sides are not known yet');
      state[f.key] = {
        state: 'awaiting_sources',
        ...(home ? { home } : {}),
        ...(away ? { away } : {}),
      };
      continue;
    }
    if (!result) {
      state[f.key] = { state: 'ready', home, away };
      continue;
    }
    if (result.winner !== home && result.winner !== away) {
      fail('invalid_result', `results.${f.key}`, 'the winner must be one of the two sides');
    }
    state[f.key] = { state: 'decided', home, away, winner: result.winner };
  }
  return state;
}
