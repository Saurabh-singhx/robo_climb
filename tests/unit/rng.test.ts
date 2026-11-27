import { describe, expect, it } from 'vitest';
import { hashStringToSeed, SeededRandom } from '../../src/core/Random';
import { FALL_TAUNTS } from '../../src/ui/Toasts';

describe('SeededRandom determinism and non-repeating picker', () => {
  it('produces identical sequences for identical seeds', () => {
    const a = new SeededRandom(hashStringToSeed('NEON-ASCENT'));
    const b = new SeededRandom(hashStringToSeed('NEON-ASCENT'));
    for (let i = 0; i < 20; i += 1) {
      expect(a.next()).toBe(b.next());
    }
  });

  it('never repeats the same index back-to-back with pickNoRepeat', () => {
    const rng = new SeededRandom(777);
    expect(FALL_TAUNTS.length).toBeGreaterThanOrEqual(40);
    let last = -1;
    for (let i = 0; i < 200; i += 1) {
      const picked = rng.pickNoRepeat(FALL_TAUNTS, last);
      expect(picked.index).not.toBe(last);
      last = picked.index;
    }
  });
});
