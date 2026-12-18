import { EngineIssue, fail, throwIfAny } from './errors';
import { Criterion, rankWithRestart } from './ranking';
import { checkIds, isNonNegativeInt } from './util';

export type EntryType = 'individual' | 'clan';

/**
 * One league or group fixture. `status`:
 * - `final`: an authoritative finalized result; the only kind that counts.
 * - `void`: closed by staff under the published policy; no points and no result for anyone, but it
 *   no longer holds the group open.
 * - `pending`: not finalized yet (scheduled, postponed, disputed …); the group is incomplete.
 *
 * `result.home` / `result.away` are goals for individuals and **individual games won** for clans.
 * A clan result may carry `footballGoals` for display; the engine never reads them.
 */
export interface StandingsFixture {
  readonly key: string;
  readonly home: string;
  readonly away: string;
  readonly status: 'final' | 'void' | 'pending';
  readonly result?: {
    readonly home: number;
    readonly away: number;
    readonly footballGoals?: { readonly home: number; readonly away: number };
  };
}

export interface PointsRule {
  readonly win: number;
  readonly draw: number;
  readonly loss: number;
}

/** Approved default (O-16): 3 for a win, 1 for a draw, 0 for a loss. */
export const DEFAULT_POINTS: PointsRule = { win: 3, draw: 1, loss: 0 };

export interface StandingsInput {
  readonly entryType: EntryType;
  readonly entries: readonly string[];
  readonly fixtures: readonly StandingsFixture[];
  readonly points?: PointsRule;
  /**
   * The published class of each position (index 0 = 1st), for example
   * `['qualify-1', 'qualify-2', 'out', 'out']`. A tie whose positions all share one class is a
   * shared rank; a tie across classes is consequential and needs a sporting playoff. Without
   * classes, every remaining tie is shared.
   */
  readonly positionClasses?: readonly string[];
}

export interface StandingRow {
  readonly entryId: string;
  /** 1-based; entries in one tied block share the first position of the block. */
  readonly position: number;
  readonly tied: boolean;
  readonly played: number;
  readonly won: number;
  readonly drawn: number;
  readonly lost: number;
  /** Goals for individuals; individual games for clans. */
  readonly for: number;
  readonly against: number;
  readonly difference: number;
  readonly points: number;
}

export interface Tie {
  /** 1-based first position of the tied block. */
  readonly start: number;
  readonly entries: readonly string[];
  readonly classes: readonly string[];
  /** True when the tie crosses a title, qualification or consequential-seed boundary. */
  readonly consequential: boolean;
}

export interface StandingsResult {
  /** True when every fixture is final or void. Until then the table is provisional. */
  readonly complete: boolean;
  readonly rows: readonly StandingRow[];
  readonly ties: readonly Tie[];
  /** Ties that need a sporting playoff. Empty while the table is provisional. */
  readonly playoffsNeeded: readonly Tie[];
}

interface Stat {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  for: number;
  against: number;
  points: number;
}

export function computeStandings(input: StandingsInput): StandingsResult {
  const issues: EngineIssue[] = checkIds(input.entries, 'entries', 2);
  if (input.entryType !== 'individual' && input.entryType !== 'clan') {
    issues.push({
      code: 'invalid_value',
      path: 'entryType',
      message: 'must be individual or clan',
    });
  }
  const points = input.points ?? DEFAULT_POINTS;
  for (const k of ['win', 'draw', 'loss'] as const) {
    if (!isNonNegativeInt(points[k])) {
      issues.push({
        code: 'invalid_value',
        path: `points.${k}`,
        message: 'must be a whole number ≥ 0',
      });
    }
  }
  if (!(points.win > points.draw && points.draw >= points.loss)) {
    issues.push({ code: 'invalid_value', path: 'points', message: 'needs win > draw ≥ loss' });
  }
  if (input.positionClasses && input.positionClasses.length !== input.entries.length) {
    issues.push({
      code: 'invalid_classes',
      path: 'positionClasses',
      message: 'needs one class per position',
    });
  }
  const known = new Set(input.entries);
  const keys = new Set<string>();
  input.fixtures.forEach((f, i) => {
    const path = `fixtures[${i}]`;
    if (keys.has(f.key))
      issues.push({ code: 'invalid_value', path, message: `duplicate key ${f.key}` });
    keys.add(f.key);
    if (!known.has(f.home) || !known.has(f.away)) {
      issues.push({
        code: 'unknown_entry',
        path,
        message: 'both sides must be entries of this table',
      });
    }
    if (f.home === f.away)
      issues.push({ code: 'invalid_value', path, message: 'home and away must differ' });
    if (!['final', 'void', 'pending'].includes(f.status)) {
      issues.push({
        code: 'invalid_value',
        path: `${path}.status`,
        message: 'must be final, void or pending',
      });
    }
    if (f.status === 'final') {
      if (!f.result || !isNonNegativeInt(f.result.home) || !isNonNegativeInt(f.result.away)) {
        issues.push({
          code: 'invalid_result',
          path: `${path}.result`,
          message: 'a final fixture needs whole-number scores',
        });
      }
    } else if (f.result) {
      issues.push({
        code: 'invalid_result',
        path: `${path}.result`,
        message: 'only a final fixture has a result',
      });
    }
  });
  throwIfAny(issues);

  const finals = input.fixtures.filter((f) => f.status === 'final');
  const complete = input.fixtures.every((f) => f.status !== 'pending');

  const tally = (subset: ReadonlySet<string> | null): Map<string, Stat> => {
    const s = new Map<string, Stat>();
    for (const id of subset ?? known)
      s.set(id, { played: 0, won: 0, drawn: 0, lost: 0, for: 0, against: 0, points: 0 });
    for (const f of finals) {
      if (subset && (!subset.has(f.home) || !subset.has(f.away))) continue;
      const h = s.get(f.home)!;
      const a = s.get(f.away)!;
      // Individuals: goals. Clans: individual games won. Football goals are never read here.
      const hs = f.result!.home;
      const as = f.result!.away;
      h.played++;
      a.played++;
      h.for += hs;
      h.against += as;
      a.for += as;
      a.against += hs;
      if (hs > as) {
        h.won++;
        a.lost++;
        h.points += points.win;
        a.points += points.loss;
      } else if (hs < as) {
        a.won++;
        h.lost++;
        a.points += points.win;
        h.points += points.loss;
      } else {
        // A level clan encounter in league or group play is a draw (O-16).
        h.drawn++;
        a.drawn++;
        h.points += points.draw;
        a.points += points.draw;
      }
    }
    return s;
  };

  const overall = tally(null);
  const keyOf = (m: Map<string, Stat>, pick: (s: Stat) => number) =>
    new Map([...m].map(([id, st]) => [id, pick(st)]));

  const criteria: Criterion[] = [
    // 1. Head-to-head points among the tied entries (a mini-table for three or more).
    (subset) => keyOf(tally(new Set(subset)), (s) => s.points),
    // 2. Overall difference: goals (individuals) or individual games won minus lost (clans).
    () => keyOf(overall, (s) => s.for - s.against),
    // 3. Overall goals scored (individuals) or individual games won (clans).
    () => keyOf(overall, (s) => s.for),
  ];
  const blocks = rankWithRestart(
    input.entries,
    keyOf(overall, (s) => s.points),
    criteria,
  );

  const classes = input.positionClasses;
  const rows: StandingRow[] = [];
  const ties: Tie[] = [];
  let position = 1;
  for (const block of blocks) {
    for (const id of block) {
      const st = overall.get(id)!;
      rows.push({
        entryId: id,
        position,
        tied: block.length > 1,
        ...st,
        difference: st.for - st.against,
      });
    }
    if (block.length > 1) {
      const span = classes
        ? classes.slice(position - 1, position - 1 + block.length)
        : block.map(() => 'shared');
      ties.push({
        start: position,
        entries: block,
        classes: span,
        consequential: new Set(span).size > 1,
      });
    }
    position += block.length;
  }
  return {
    complete,
    rows,
    ties,
    playoffsNeeded: complete ? ties.filter((t) => t.consequential) : [],
  };
}

/** Throws unless the standings are complete; for callers that must not act on a provisional table. */
export function assertComplete(result: StandingsResult): void {
  if (!result.complete)
    fail('invalid_value', 'fixtures', 'the table is provisional: a fixture is still pending');
}
