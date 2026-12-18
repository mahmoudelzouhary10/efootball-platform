import { EngineIssue, fail, throwIfAny } from './errors';
import { KnockoutBracket, Slot, bracketFromSeeds } from './knockout';
import { DrawRandomness, assertRandomness, shuffle } from './random';
import { RoundRobinSchedule, buildRoundRobin } from './round-robin';
import { GROUP_LABELS, checkIds } from './util';

/** Approved cap (18 Dec 2026): a group inside a multi-stage competition has at most 8 entries. */
export const MAX_GROUP_SIZE = 8;

export interface GroupAllocationInput {
  readonly entries: readonly { readonly id: string; readonly seed?: number }[];
  readonly groupCount: number;
  /**
   * `snake`: pots in seed order, filled A→Z then Z→A. `pot_draw`: each pot is drawn into the groups
   * in order. Unseeded entries are always placed by the draw.
   */
  readonly method: 'snake' | 'pot_draw';
  readonly randomness: DrawRandomness;
}

export interface Group {
  /** 1-based group number; `label` A, B, C … */
  readonly group: number;
  readonly label: string;
  /** Draw-position order inside the group. */
  readonly entries: readonly string[];
}

export function allocateGroups(input: GroupAllocationInput): Group[] {
  assertRandomness(input.randomness);
  const ids = (input.entries ?? []).map((e) => e.id);
  const issues: EngineIssue[] = checkIds(ids, 'entries', 2);
  const g = input.groupCount;
  if (!Number.isInteger(g) || g < 2 || g > GROUP_LABELS.length) {
    issues.push({ code: 'invalid_value', path: 'groupCount', message: 'must be 2 to 26' });
  } else if (ids.length < 2 * g) {
    issues.push({
      code: 'not_enough_entries',
      path: 'entries',
      message: `${g} groups need at least ${2 * g} entries`,
    });
  } else if (Math.ceil(ids.length / g) > MAX_GROUP_SIZE) {
    issues.push({
      code: 'group_too_large',
      path: 'groupCount',
      message: `groups would hold ${Math.ceil(ids.length / g)} entries; the cap is ${MAX_GROUP_SIZE}`,
    });
  }
  const seeded = input.entries.filter((e) => e.seed !== undefined);
  const seeds = seeded.map((e) => e.seed!).sort((a, b) => a - b);
  if (seeds.some((s, i) => s !== i + 1)) {
    issues.push({ code: 'invalid_seed', path: 'entries', message: 'seeds must be 1..s' });
  }
  if (input.method !== 'snake' && input.method !== 'pot_draw') {
    issues.push({ code: 'invalid_value', path: 'method', message: 'must be snake or pot_draw' });
  }
  throwIfAny(issues);

  const order = [
    ...[...seeded].sort((a, b) => a.seed! - b.seed!).map((e) => e.id),
    ...shuffle(
      input.entries.filter((e) => e.seed === undefined).map((e) => e.id),
      input.randomness,
      'groups/unseeded',
    ),
  ];
  const groups: string[][] = Array.from({ length: g }, () => []);
  for (let pot = 0; pot * g < order.length; pot++) {
    let members = order.slice(pot * g, pot * g + g);
    if (input.method === 'pot_draw')
      members = shuffle(members, input.randomness, `groups/pot-${pot + 1}`);
    const targets = [...Array(g).keys()];
    if (input.method === 'snake' && pot % 2 === 1) targets.reverse();
    members.forEach((id, i) => groups[targets[i]!]!.push(id));
  }
  return groups.map((entries, i) => ({ group: i + 1, label: GROUP_LABELS[i]!, entries }));
}

export interface GroupStage {
  readonly groups: readonly (Group & { readonly schedule: RoundRobinSchedule })[];
}

export function buildGroupStage(groups: readonly Group[], legs: 1 | 2): GroupStage {
  return {
    groups: groups.map((g) => ({
      ...g,
      schedule: buildRoundRobin({ entries: g.entries, legs, keyPrefix: `G${g.label}-` }),
    })),
  };
}

export interface GroupSource {
  readonly group: number;
  readonly rank: number;
}

export interface CrossoverInput {
  readonly groupCount: number;
  readonly qualifiersPerGroup: number;
  /**
   * An explicit, published seed order of qualifiers (seed 1 first). Without it: all group winners
   * in group order, then all runners-up, and so on (two groups: A1 v B2, B1 v A2).
   */
  readonly seedOrder?: readonly GroupSource[];
}

/**
 * The knockout that follows the groups. Its slots are group places, filled only when a group is
 * complete. A first-round meeting of two entries from the same group is refused: the organizer must
 * publish another seed order.
 */
export function buildGroupKnockout(input: CrossoverInput): KnockoutBracket {
  const { groupCount: g, qualifiersPerGroup: q } = input;
  if (!Number.isInteger(g) || g < 1) fail('invalid_value', 'groupCount', 'must be at least 1');
  if (!Number.isInteger(q) || q < 1)
    fail('invalid_value', 'qualifiersPerGroup', 'must be at least 1');
  if (g * q < 2)
    fail('not_enough_entries', 'qualifiersPerGroup', 'the knockout needs at least 2 qualifiers');

  let sources: GroupSource[];
  if (input.seedOrder) {
    const expected = new Set<string>();
    for (let rank = 1; rank <= q; rank++)
      for (let group = 1; group <= g; group++) expected.add(`${group}:${rank}`);
    const given = input.seedOrder.map((s) => `${s.group}:${s.rank}`);
    if (
      given.length !== expected.size ||
      new Set(given).size !== given.length ||
      given.some((k) => !expected.has(k))
    ) {
      fail('crossover_invalid', 'seedOrder', 'must list every qualifying group place exactly once');
    }
    sources = [...input.seedOrder];
  } else {
    sources = [];
    for (let rank = 1; rank <= q; rank++)
      for (let group = 1; group <= g; group++) sources.push({ group, rank });
  }

  const bracket = bracketFromSeeds(
    sources.map((s): Slot => ({ type: 'group_rank', group: s.group, rank: s.rank })),
  );
  for (const f of bracket.fixtures) {
    if (f.round !== 1 || f.kind !== 'played') continue;
    if (
      f.home.type === 'group_rank' &&
      f.away.type === 'group_rank' &&
      f.home.group === f.away.group
    ) {
      fail(
        'crossover_same_group',
        'seedOrder',
        `${GROUP_LABELS[f.home.group - 1]}${f.home.rank} would meet ${GROUP_LABELS[f.away.group - 1]}${f.away.rank} in the first round; publish another seed order`,
      );
    }
  }
  return bracket;
}
