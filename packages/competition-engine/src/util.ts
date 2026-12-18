import { EngineIssue } from './errors';

export function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/** Issues for an id list: at least `min` ids, non-empty strings, no duplicates. */
export function checkIds(ids: readonly string[], path: string, min: number): EngineIssue[] {
  const issues: EngineIssue[] = [];
  if (!Array.isArray(ids)) {
    return [{ code: 'invalid_value', path, message: 'must be a list of entry ids' }];
  }
  if (ids.length < min) {
    issues.push({
      code: 'not_enough_entries',
      path,
      message: `needs at least ${min} entries, got ${ids.length}`,
    });
  }
  const seen = new Set<string>();
  ids.forEach((id, i) => {
    if (typeof id !== 'string' || id.length === 0) {
      issues.push({
        code: 'invalid_value',
        path: `${path}[${i}]`,
        message: 'must be a non-empty id',
      });
    } else if (seen.has(id)) {
      issues.push({
        code: 'duplicate_entry',
        path: `${path}[${i}]`,
        message: `"${id}" appears twice`,
      });
    } else seen.add(id);
  });
  return issues;
}

export function isNonNegativeInt(x: unknown): x is number {
  return typeof x === 'number' && Number.isInteger(x) && x >= 0;
}

/** Groups ids by a numeric key, best (highest) first. */
export function groupByKeyDesc(
  ids: readonly string[],
  key: ReadonlyMap<string, number>,
): string[][] {
  const buckets = new Map<number, string[]>();
  for (const id of ids) {
    const k = key.get(id) ?? 0;
    const b = buckets.get(k);
    if (b) b.push(id);
    else buckets.set(k, [id]);
  }
  return [...buckets.entries()].sort((a, b) => b[0] - a[0]).map(([, v]) => v.sort());
}

export const GROUP_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
