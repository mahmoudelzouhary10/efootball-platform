import { describe, expect, it } from 'vitest';
import { EngineError } from '../errors';
import { RandomStream, shuffle } from '../random';
import { RAND_A, RAND_B, ids } from './helpers';

describe('draw randomness', () => {
  it('is deterministic for the same randomness and context', () => {
    const a = new RandomStream(RAND_A, 'ctx');
    const b = new RandomStream(RAND_A, 'ctx');
    const xs = Array.from({ length: 50 }, () => a.nextUint32());
    expect(Array.from({ length: 50 }, () => b.nextUint32())).toEqual(xs);
  });

  it('separates contexts and randomness values', () => {
    const one = Array.from(
      { length: 8 },
      (
        (s) => () =>
          s.nextUint32()
      )(new RandomStream(RAND_A, 'x')),
    );
    const two = Array.from(
      { length: 8 },
      (
        (s) => () =>
          s.nextUint32()
      )(new RandomStream(RAND_A, 'y')),
    );
    const three = Array.from(
      { length: 8 },
      (
        (s) => () =>
          s.nextUint32()
      )(new RandomStream(RAND_B, 'x')),
    );
    expect(one).not.toEqual(two);
    expect(one).not.toEqual(three);
  });

  it('nextInt stays in range and covers it', () => {
    const s = new RandomStream(RAND_A, 'range');
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const x = s.nextInt(7);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(7);
      seen.add(x);
    }
    expect(seen.size).toBe(7);
  });

  it('refuses randomness that is not 32 bytes of lowercase hex', () => {
    for (const hex of ['', 'ab', 'G'.repeat(64), 'AB'.repeat(32), 'a'.repeat(63)]) {
      expect(() => new RandomStream({ hex }, 'x')).toThrow(EngineError);
    }
  });

  it('shuffle ignores the caller order and returns a permutation', () => {
    const list = ids(10);
    const a = shuffle(list, RAND_A, 'k');
    const b = shuffle([...list].reverse(), RAND_A, 'k');
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual(list);
    expect(shuffle(list, RAND_B, 'k')).not.toEqual(a);
  });
});
