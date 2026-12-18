import { DrawRandomness } from '../random';

export const RAND_A: DrawRandomness = { hex: '3f'.repeat(32) };
export const RAND_B: DrawRandomness = { hex: 'c4'.repeat(32) };

export const ids = (n: number, prefix = 'E') =>
  Array.from({ length: n }, (_, i) => `${prefix}${String(i + 1).padStart(2, '0')}`);

/** Freezes deeply, so any mutation of an input throws in strict mode. */
export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/** Small deterministic PRNG for property tests (test data only, never for draws). */
export function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}
