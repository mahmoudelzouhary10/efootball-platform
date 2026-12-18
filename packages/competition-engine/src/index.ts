/**
 * @efp/competition-engine — the pure rules of the competition engine (Phase 03, P03-01).
 *
 * No I/O, no clock, no hidden randomness, no database. Every function is deterministic: the same
 * inputs (including the explicit draw randomness) give the same output, and inputs are never
 * mutated. Invalid input is refused with an `EngineError` listing every problem.
 */
export * from './errors';
export * from './random';
export * from './knockout';
export * from './round-robin';
export * from './groups';
export * from './ranking';
export * from './standings';
export * from './playoff';
export * from './caps';
export { nextPowerOfTwo } from './util';

/**
 * Published with every draw. Bump it whenever an algorithm's output for the same inputs and
 * randomness would change, so a stored draw always names the code that recomputes it.
 */
export const ALGORITHM_VERSION = 'efp-engine/1';
