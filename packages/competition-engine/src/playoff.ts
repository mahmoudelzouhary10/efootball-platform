import { EngineIssue, fail, throwIfAny } from './errors';
import { rankWithRestart } from './ranking';
import { DrawRandomness, assertRandomness, shuffle } from './random';
import { checkIds } from './util';

/**
 * Sporting playoffs for a consequential tie (approved 18 Dec 2026, plan §6.3).
 *
 * - Two tied: one decisive fixture.
 * - Three or four: a decisive mini-league, ranked by wins, then head-to-head wins (with the restart
 *   rule). A subset of three or more that is still tied and consequential plays it once more, at
 *   most. Settled places are never replayed; the two-round limit is counted for the whole tie and
 *   is not reset when the subset shrinks. Two left: one decisive fixture.
 * - Five or more, or still tied after the limit: a knockout with the placement matches needed. The
 *   explicit randomness sets pairings only. With an odd pool one entry sits out that round. If
 *   there are fewer winners than places left, the winners take places and the losers (and the one
 *   sitting out) play on for the rest; otherwise the losers are out and the winners (and the one
 *   sitting out) play on. The one sitting out always plays again before it gains or loses a place,
 *   so no lottery or bye alone awards a contested place.
 * - Boundaries are settled from the bottom up: first who is in, then, if the classes above differ
 *   (seed order matters), their order.
 *
 * The procedure is a pure function of the tie, the published classes, the explicit randomness and
 * the decisive games played so far. Each call either says which games to play next, or gives the
 * final placing. Every game must have a winner (decided by the game's own rules).
 */
export interface PlayoffInput {
  /** The tied entries. */
  readonly entries: readonly string[];
  /** The published class of each tied position, best first (same length as `entries`). */
  readonly classes: readonly string[];
  /** Decisive games already played: game id → winner. */
  readonly games: Readonly<Record<string, string>>;
  readonly randomness: DrawRandomness;
}

export interface PlannedGame {
  readonly id: string;
  readonly kind: 'decider' | 'mini_league' | 'knockout';
  /** Mini-league round (1 or 2) or knockout round inside its contest. */
  readonly round: number;
  readonly home: string;
  readonly away: string;
}

export interface PlacedBlock {
  /** 0-based offset inside the tied span. */
  readonly start: number;
  /** One entry, or several sharing places of a single class (their order does not matter). */
  readonly entries: readonly string[];
  readonly class: string;
}

export type PlayoffOutcome =
  | { readonly status: 'complete'; readonly blocks: readonly PlacedBlock[] }
  | { readonly status: 'pending'; readonly games: readonly PlannedGame[] };

interface Ctx {
  readonly games: Readonly<Record<string, string>>;
  readonly randomness: DrawRandomness;
  readonly used: Set<string>;
  readonly pending: PlannedGame[];
}

interface Part {
  readonly blocks: PlacedBlock[];
  readonly done: boolean;
}

const runsOf = (classes: readonly string[]) => {
  const runs: { cls: string; size: number }[] = [];
  for (const c of classes) {
    const last = runs[runs.length - 1];
    if (last && last.cls === c) last.size++;
    else runs.push({ cls: c, size: 1 });
  }
  return runs;
};

const pairId = (a: string, b: string) => (a < b ? `${a}~${b}` : `${b}~${a}`);

export function resolvePlayoff(input: PlayoffInput): PlayoffOutcome {
  assertRandomness(input.randomness);
  const issues: EngineIssue[] = checkIds(input.entries, 'entries', 2);
  if (!Array.isArray(input.classes) || input.classes.length !== input.entries.length) {
    issues.push({
      code: 'invalid_classes',
      path: 'classes',
      message: 'needs one class per tied position',
    });
  }
  throwIfAny(issues);
  const ctx: Ctx = {
    games: input.games,
    randomness: input.randomness,
    used: new Set(),
    pending: [],
  };
  const part = resolve([...input.entries].sort(), input.classes, 'po', 0, 'normal', ctx);

  const planned = new Set(ctx.pending.map((g) => g.id));
  for (const id of Object.keys(input.games)) {
    if (!ctx.used.has(id) && !planned.has(id)) {
      fail('invalid_result', `games.${id}`, 'this game is not part of the playoff');
    }
  }
  if (!part.done) return { status: 'pending', games: ctx.pending };
  return { status: 'complete', blocks: part.blocks.sort((a, b) => a.start - b.start) };
}

/** Reads a decisive game; records it as planned when it has not been played yet. */
function play(ctx: Ctx, game: PlannedGame): string | undefined {
  const winner = ctx.games[game.id];
  if (winner === undefined) {
    ctx.pending.push(game);
    return undefined;
  }
  if (winner !== game.home && winner !== game.away) {
    fail('invalid_result', `games.${game.id}`, 'the winner must be one of the two sides');
  }
  ctx.used.add(game.id);
  return winner;
}

function resolve(
  pool: string[],
  classes: readonly string[],
  path: string,
  miniRounds: number,
  mode: 'normal' | 'knockout',
  ctx: Ctx,
): Part {
  const runs = runsOf(classes);
  if (runs.length === 1) {
    // Every place here has the same class: nothing to play for, the rank is shared.
    return { blocks: [{ start: 0, entries: pool, class: runs[0]!.cls }], done: true };
  }
  if (pool.length === 2) {
    const [a, b] = pool as [string, string];
    const winner = play(ctx, {
      id: `${path}/d:${pairId(a, b)}`,
      kind: 'decider',
      round: 1,
      home: a,
      away: b,
    });
    if (!winner) return { blocks: [], done: false };
    const loser = winner === a ? b : a;
    return {
      blocks: [
        { start: 0, entries: [winner], class: classes[0]! },
        { start: 1, entries: [loser], class: classes[1]! },
      ],
      done: true,
    };
  }
  if (mode === 'normal' && pool.length <= 4 && miniRounds < 2) {
    return miniLeague(pool, classes, path, miniRounds + 1, ctx);
  }
  return knockoutSplit(pool, classes, path, miniRounds, ctx);
}

function miniLeague(
  pool: string[],
  classes: readonly string[],
  path: string,
  round: number,
  ctx: Ctx,
): Part {
  const games: PlannedGame[] = [];
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++)
      games.push({
        id: `${path}/ml${round}:${pairId(pool[i]!, pool[j]!)}`,
        kind: 'mini_league',
        round,
        home: pool[i]!,
        away: pool[j]!,
      });
  const winners = games.map((g) => play(ctx, g));
  if (winners.some((w) => w === undefined)) return { blocks: [], done: false };

  const winsAmong = (subset: readonly string[]) => {
    const inSet = new Set(subset);
    const wins = new Map(subset.map((id) => [id, 0]));
    games.forEach((g, i) => {
      if (inSet.has(g.home) && inSet.has(g.away)) wins.set(winners[i]!, wins.get(winners[i]!)! + 1);
    });
    return wins;
  };
  // Wins, then head-to-head wins among the still-tied, with the restart rule.
  const order = rankWithRestart(pool, winsAmong(pool), [winsAmong]);
  return placeBlocks(order, classes, path, round, ctx);
}

/** Places ranked blocks; any block still consequential continues, keeping the round count. */
function placeBlocks(
  order: string[][],
  classes: readonly string[],
  path: string,
  miniRounds: number,
  ctx: Ctx,
): Part {
  const blocks: PlacedBlock[] = [];
  let done = true;
  let offset = 0;
  for (const block of order) {
    const sub = classes.slice(offset, offset + block.length);
    if (block.length === 1) {
      blocks.push({ start: offset, entries: block, class: sub[0]! });
    } else {
      // Size two always plays one decisive fixture; three or more repeat the mini-league once at
      // most, then go to the knockout.
      const mode = block.length >= 3 && miniRounds >= 2 ? 'knockout' : 'normal';
      const child = resolve(block, sub, `${path}/p${offset}`, miniRounds, mode, ctx);
      done &&= child.done;
      blocks.push(...child.blocks.map((b) => ({ ...b, start: b.start + offset })));
    }
    offset += block.length;
  }
  return { blocks, done };
}

/** Knockout fallback: settle the lowest boundary first (who is in), then the order above it. */
function knockoutSplit(
  pool: string[],
  classes: readonly string[],
  path: string,
  miniRounds: number,
  ctx: Ctx,
): Part {
  const runs = runsOf(classes);
  const bottom = runs[runs.length - 1]!;
  const places = pool.length - bottom.size;
  const contest = selectTop(pool, places, `${path}/ko`, ctx);
  if (!contest) return { blocks: [], done: false };
  const top = resolve(
    contest.in.sort(),
    classes.slice(0, places),
    `${path}/t`,
    miniRounds,
    'knockout',
    ctx,
  );
  return {
    blocks: [...top.blocks, { start: places, entries: contest.out.sort(), class: bottom.cls }],
    done: top.done,
  };
}

/** Plays knockout rounds until exactly `places` entries are in. Undefined while games are missing. */
function selectTop(
  pool: string[],
  places: number,
  path: string,
  ctx: Ctx,
): { in: string[]; out: string[] } | undefined {
  const qualified: string[] = [];
  const out: string[] = [];
  let current = pool;
  let left = places;
  for (let round = 1; ; round++) {
    if (left === 0) return { in: qualified, out: [...out, ...current] };
    if (left === current.length) return { in: [...qualified, ...current], out };
    // The published draw sets pairings only.
    const order = shuffle(current, ctx.randomness, `${path}/r${round}`);
    const sitter = order.length % 2 === 1 ? order[order.length - 1]! : null;
    const wins: string[] = [];
    const losses: string[] = [];
    let missing = false;
    for (let i = 0; i + 1 < order.length; i += 2) {
      const home = order[i]!;
      const away = order[i + 1]!;
      const winner = play(ctx, {
        id: `${path}/r${round}:m${i / 2 + 1}`,
        kind: 'knockout',
        round,
        home,
        away,
      });
      if (!winner) {
        missing = true;
        continue;
      }
      wins.push(winner);
      losses.push(winner === home ? away : home);
    }
    if (missing) return undefined;
    const rest = sitter ? [sitter] : [];
    if (wins.length < left) {
      qualified.push(...wins);
      left -= wins.length;
      current = [...losses, ...rest];
    } else {
      out.push(...losses);
      current = [...wins, ...rest];
    }
  }
}

export interface KnockoutContestInput {
  readonly entries: readonly string[];
  /** How many of them take the contested places (1 to entries − 1). */
  readonly places: number;
  readonly games: Readonly<Record<string, string>>;
  readonly randomness: DrawRandomness;
}

export type KnockoutContestOutcome =
  | { readonly status: 'complete'; readonly in: readonly string[]; readonly out: readonly string[] }
  | { readonly status: 'pending'; readonly games: readonly PlannedGame[] };

/**
 * The knockout fallback on its own: which `places` of the entries take the contested places. The
 * same rule `resolvePlayoff` uses for five or more, or after the mini-league limit.
 */
export function resolveKnockoutContest(input: KnockoutContestInput): KnockoutContestOutcome {
  assertRandomness(input.randomness);
  throwIfAny(checkIds(input.entries, 'entries', 2));
  if (!Number.isInteger(input.places) || input.places < 1 || input.places >= input.entries.length) {
    fail('invalid_value', 'places', 'must be between 1 and the number of entries − 1');
  }
  const ctx: Ctx = {
    games: input.games,
    randomness: input.randomness,
    used: new Set(),
    pending: [],
  };
  const result = selectTop([...input.entries].sort(), input.places, 'ko', ctx);
  const planned = new Set(ctx.pending.map((g) => g.id));
  for (const id of Object.keys(input.games)) {
    if (!ctx.used.has(id) && !planned.has(id))
      fail('invalid_result', `games.${id}`, 'this game is not part of the contest');
  }
  if (!result) return { status: 'pending', games: ctx.pending };
  return { status: 'complete', in: result.in.sort(), out: result.out.sort() };
}
