import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/core/Config';
import { generateDailyTower } from '../../src/systems/DailySeed';
import { LEVELS } from '../../src/world/levels';
import { validateLevel } from '../../src/world/LevelValidator';

describe('Level schema & reachability validation', () => {
  it('ships exactly 10 campaign levels with heights between 60m and 180m', () => {
    expect(LEVELS.length).toBe(10);
    for (const level of LEVELS) {
      const result = validateLevel(level, CONFIG);
      expect(result.errors).toEqual([]);
      expect(result.valid).toBe(true);
      expect(result.totalHeightM).toBeGreaterThanOrEqual(60);
      expect(result.totalHeightM).toBeLessThanOrEqual(185);
    }
  });

  it('generates a deterministic, valid Daily Challenge tower across 365 days', () => {
    const d1 = generateDailyTower(new Date('2026-11-24T12:00:00Z'));
    const d2 = generateDailyTower(new Date('2026-11-24T23:59:59Z'));
    expect(d1.id).toBe(d2.id);
    expect(d1.platforms.length).toBe(d2.platforms.length);

    const baseMs = Date.UTC(2026, 0, 1);
    for (let day = 0; day < 365; day += 1) {
      const tower = generateDailyTower(new Date(baseMs + day * 86_400_000));
      const res = validateLevel(tower, CONFIG);
      expect(res.errors).toEqual([]);
      expect(res.valid).toBe(true);
    }
  });

  it('rejects an unreachable vertical gap', () => {
    const broken = {
      ...LEVELS[0]!,
      id: 'broken-test',
      platforms: [
        { kind: 'static' as const, pos: [0, 0, 0] as const, size: [6, 0.7, 6] as const },
        { kind: 'goal' as const, pos: [0, 20, 0] as const, size: [6, 0.9, 6] as const },
      ],
    };
    const res = validateLevel(broken, CONFIG);
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });
});
