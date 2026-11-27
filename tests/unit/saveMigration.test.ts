import { describe, expect, it } from 'vitest';
import { GhostRecorder } from '../../src/systems/GhostRecorder';
import { migrateSaveData, SaveSystem, type StorageLike } from '../../src/systems/SaveSystem';

describe('SaveSystem schema migration and persistence', () => {
  it('migrates legacy v1 save data into v2 structure cleanly', () => {
    const v1 = {
      version: 1,
      lastLevelId: 'level03',
      settings: { masterVolume: 0.5, fov: 80, bloom: false },
      bestHeights: { level01: 63, level02: 41 },
      bestTimes: { level01: 48.2 },
    };
    const migrated = migrateSaveData(v1);
    expect(migrated.version).toBe(2);
    expect(migrated.lastLevelId).toBe('level03');
    expect(migrated.settings.masterVolume).toBe(0.5);
    expect(migrated.settings.fov).toBe(80);
    expect(migrated.settings.bloom).toBe(false);
    expect(migrated.settings.touchMode).toBe('auto');
    expect(migrated.settings.touchSize).toBe('normal');
    expect(migrated.settings.touchOpacity).toBe(0.85);
    expect(migrated.levels.level01?.bestHeightM).toBe(63);
    expect(migrated.levels.level01?.bestTimeSec).toBe(48.2);
    expect(migrated.levels.level02?.bestTimeSec).toBeNull();
  });

  it('survives corrupted JSON and throwing storage gracefully', () => {
    const map = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
    };
    map.set('neon_ascent_save_v2', '{not valid json');
    const sys = new SaveSystem(storage);
    const loaded = sys.load();
    expect(loaded.version).toBe(2);

    loaded.lastLevelId = 'level05';
    sys.save(loaded);
    const reloaded = new SaveSystem(storage).load();
    expect(reloaded.lastLevelId).toBe('level05');
  });

  it('records and linearly interpolates ghost replay samples', () => {
    const rec = new GhostRecorder(10);
    rec.record(0, 0, 0, 0, 0);
    rec.record(0.2, 2, 4, -2, 1);
    const recorded = rec.getRecordedSamples();
    expect(recorded.length).toBe(2);

    rec.reset(recorded);
    const mid = rec.sampleReplay(0.1);
    expect(mid).not.toBeNull();
    expect(mid?.x).toBeCloseTo(1, 2);
    expect(mid?.y).toBeCloseTo(2, 2);
  });
});
