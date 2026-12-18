import { createHash } from 'node:crypto';
import { fail } from './errors';

/**
 * Explicit draw randomness: 32 bytes as 64 hex characters, drawn from a CSPRNG by the caller at
 * draw time, then stored and published with the result. The engine never makes randomness of its
 * own, so the same randomness and inputs always give the same draw, and anyone can recompute it.
 */
export interface DrawRandomness {
  readonly hex: string;
}

const HEX_64 = /^[0-9a-f]{64}$/;

export function assertRandomness(r: DrawRandomness, path = 'randomness'): Buffer {
  if (!r || typeof r.hex !== 'string' || !HEX_64.test(r.hex)) {
    fail('invalid_randomness', path, 'must be 64 lowercase hex characters (32 bytes)');
  }
  return Buffer.from(r.hex, 'hex');
}

/**
 * A deterministic stream of 32-bit integers: SHA-256(randomness ‖ context ‖ counter). The context
 * label keeps separate uses of one randomness (a group pot, a playoff round) independent.
 */
export class RandomStream {
  private readonly seed: Buffer;
  private readonly context: string;
  private counter = 0;
  private buffer: number[] = [];

  constructor(randomness: DrawRandomness, context: string) {
    this.seed = assertRandomness(randomness);
    this.context = context;
  }

  nextUint32(): number {
    if (this.buffer.length === 0) {
      const counter = Buffer.alloc(4);
      counter.writeUInt32BE(this.counter++);
      const block = createHash('sha256')
        .update(this.seed)
        .update(Buffer.from(this.context, 'utf8'))
        .update(counter)
        .digest();
      for (let i = 0; i < 32; i += 4) this.buffer.push(block.readUInt32BE(i));
    }
    return this.buffer.shift()!;
  }

  /** Uniform integer in [0, n), without modulo bias (rejection sampling). */
  nextInt(n: number): number {
    if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
    const limit = Math.floor(0x1_0000_0000 / n) * n;
    for (;;) {
      const x = this.nextUint32();
      if (x < limit) return x % n;
    }
  }
}

/**
 * Fisher–Yates shuffle of a copy. Items are first put in canonical order (string sort), so the
 * caller's order, insertion time or database id can never influence the result.
 */
export function shuffle(
  items: readonly string[],
  randomness: DrawRandomness,
  context: string,
): string[] {
  const out = [...items].sort();
  const stream = new RandomStream(randomness, context);
  for (let i = out.length - 1; i > 0; i--) {
    const j = stream.nextInt(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
