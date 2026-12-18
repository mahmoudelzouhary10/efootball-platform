import { groupByKeyDesc } from './util';

/**
 * A tie-break criterion. It gets the current tied subset, so head-to-head criteria can look only
 * at meetings inside that subset. Higher values rank higher.
 */
export type Criterion = (subset: readonly string[]) => ReadonlyMap<string, number>;

/**
 * The approved restart rule (O-16, plan §6.2).
 *
 * Entries are grouped by the primary key (points or wins). Inside each tied set the criteria are
 * tried in order. When one separates some entries, their places are frozen and every strictly
 * smaller set that is still tied starts again from the first criterion (head-to-head). When a
 * criterion does not shrink the set, the next one is tried. A set no criterion separates is
 * returned as one block: a tie for the caller to share or to settle by a sporting playoff.
 *
 * Returns blocks in rank order. Ids inside a block are sorted only for stable output; their order
 * means nothing.
 */
export function rankWithRestart(
  ids: readonly string[],
  primary: ReadonlyMap<string, number>,
  criteria: readonly Criterion[],
): string[][] {
  const out: string[][] = [];
  for (const group of groupByKeyDesc(ids, primary)) out.push(...resolveTied(group, criteria));
  return out;
}

function resolveTied(set: string[], criteria: readonly Criterion[]): string[][] {
  if (set.length === 1) return [set];
  for (const criterion of criteria) {
    const groups = groupByKeyDesc(set, criterion(set));
    if (groups.length > 1) {
      // Some places are now settled; each smaller tied group restarts at head-to-head.
      return groups.flatMap((g) => resolveTied(g, criteria));
    }
  }
  return [set];
}
