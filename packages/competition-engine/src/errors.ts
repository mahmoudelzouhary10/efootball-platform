/** One problem found in an input. `path` points at the field, for example `format.groupCount`. */
export interface EngineIssue {
  readonly code: EngineIssueCode;
  readonly path: string;
  readonly message: string;
}

export type EngineIssueCode =
  | 'invalid_value'
  | 'cap_exceeded'
  | 'group_too_large'
  | 'not_enough_entries'
  | 'duplicate_entry'
  | 'unknown_entry'
  | 'invalid_seed'
  | 'crossover_same_group'
  | 'crossover_invalid'
  | 'invalid_randomness'
  | 'invalid_result'
  | 'invalid_classes';

/**
 * The engine refuses invalid input by throwing this, with every problem it found, so a caller can
 * show them all at once. The engine never repairs or guesses an input.
 */
export class EngineError extends Error {
  readonly issues: readonly EngineIssue[];

  constructor(issues: readonly EngineIssue[]) {
    super(issues.map((i) => `${i.path}: ${i.message}`).join('; '));
    this.name = 'EngineError';
    this.issues = issues;
  }
}

export function fail(code: EngineIssueCode, path: string, message: string): never {
  throw new EngineError([{ code, path, message }]);
}

/** Throws all collected issues, if any. */
export function throwIfAny(issues: readonly EngineIssue[]): void {
  if (issues.length > 0) throw new EngineError(issues);
}
