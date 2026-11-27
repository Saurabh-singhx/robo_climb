/**
 * Deterministic seeded PRNG using mulberry32.
 * Used for procedural music, daily towers, particle jitter, and audio variation.
 */
export class SeededRandom {
  private state: number;

  public constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Returns a float uniformly distributed in [0, 1). */
  public next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns a float in [min, max). */
  public range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Returns an integer in [min, max] inclusive. */
  public int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** Picks a random element from a non-empty readonly array. */
  public pick<T>(items: readonly T[]): T {
    const idx = Math.floor(this.next() * items.length);
    const chosen = items[idx];
    if (chosen === undefined) {
      throw new Error('SeededRandom.pick called with empty array');
    }
    return chosen;
  }

  /** Picks an element guaranteed not to repeat `lastIndex` when length > 1. */
  public pickNoRepeat<T>(items: readonly T[], lastIndex: number): { item: T; index: number } {
    if (items.length === 0) {
      throw new Error('SeededRandom.pickNoRepeat called with empty array');
    }
    if (items.length === 1) {
      return { item: items[0] as T, index: 0 };
    }
    let idx = Math.floor(this.next() * items.length);
    if (idx === lastIndex) {
      idx = (idx + 1 + Math.floor(this.next() * (items.length - 1))) % items.length;
    }
    return { item: items[idx] as T, index: idx };
  }
}

/** Hashes an arbitrary string into a deterministic 32-bit unsigned seed (FNV-1a). */
export function hashStringToSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
