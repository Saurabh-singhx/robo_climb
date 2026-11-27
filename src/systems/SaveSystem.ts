import { createDefaultSettings, type UserSettings } from '../core/Config';

/** Compact ghost frame sample recorded during a run. */
export interface GhostSample {
  readonly t: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

/** Per-level persisted performance statistics. */
export interface LevelStats {
  bestHeightM: number;
  bestTimeSec: number | null;
  totalFalls: number;
  completions: number;
  bestGhost: GhostSample[];
}

/** Current v2 save schema persisted to localStorage. */
export interface SaveData {
  version: 2;
  settings: UserSettings;
  levels: Record<string, LevelStats>;
  lastLevelId: string;
}

/** Minimal storage interface so SaveSystem is 100% unit-testable in Node. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const SAVE_KEY = 'neon_ascent_save_v2';

/** Creates an empty default LevelStats record. */
export function createEmptyLevelStats(): LevelStats {
  return {
    bestHeightM: 0,
    bestTimeSec: null,
    totalFalls: 0,
    completions: 0,
    bestGhost: [],
  };
}

/** Creates a fresh v2 SaveData object with default settings. */
export function createDefaultSave(): SaveData {
  return {
    version: 2,
    settings: createDefaultSettings(),
    levels: {},
    lastLevelId: 'level01',
  };
}

/**
 * Pure schema migration function converting legacy v1 or partial JSON blobs
 * safely into a valid v2 SaveData structure.
 */
export function migrateSaveData(raw: unknown): SaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  // Migrate settings with field-by-field validation.
  if (obj.settings && typeof obj.settings === 'object') {
    const s = obj.settings as Record<string, unknown>;
    const def = base.settings;
    base.settings = {
      masterVolume: typeof s.masterVolume === 'number' ? s.masterVolume : def.masterVolume,
      musicVolume: typeof s.musicVolume === 'number' ? s.musicVolume : def.musicVolume,
      sfxVolume: typeof s.sfxVolume === 'number' ? s.sfxVolume : def.sfxVolume,
      mouseSensitivity:
        typeof s.mouseSensitivity === 'number' ? s.mouseSensitivity : def.mouseSensitivity,
      fov: typeof s.fov === 'number' ? s.fov : def.fov,
      screenShake: typeof s.screenShake === 'boolean' ? s.screenShake : def.screenShake,
      bloom: typeof s.bloom === 'boolean' ? s.bloom : def.bloom,
      quality:
        s.quality === 'low' || s.quality === 'medium' || s.quality === 'high'
          ? s.quality
          : def.quality,
      reduceFlashing: typeof s.reduceFlashing === 'boolean' ? s.reduceFlashing : def.reduceFlashing,
      showGhost: typeof s.showGhost === 'boolean' ? s.showGhost : def.showGhost,
      touchMode:
        s.touchMode === 'auto' || s.touchMode === 'on' || s.touchMode === 'off'
          ? s.touchMode
          : def.touchMode,
      touchSize: s.touchSize === 'normal' || s.touchSize === 'large' ? s.touchSize : def.touchSize,
      touchOpacity:
        typeof s.touchOpacity === 'number' && Number.isFinite(s.touchOpacity)
          ? Math.max(0.4, Math.min(1, s.touchOpacity))
          : def.touchOpacity,
      touchSensitivity:
        typeof s.touchSensitivity === 'number' && Number.isFinite(s.touchSensitivity)
          ? Math.max(0.3, Math.min(2.5, s.touchSensitivity))
          : def.touchSensitivity,
    };
  }

  if (typeof obj.lastLevelId === 'string' && obj.lastLevelId.length > 0) {
    base.lastLevelId = obj.lastLevelId;
  }

  // Handle v1 schema where `bestTimes` / `bestHeights` lived in flat maps.
  if (obj.version === 1) {
    const heights = (obj.bestHeights ?? {}) as Record<string, unknown>;
    const times = (obj.bestTimes ?? {}) as Record<string, unknown>;
    const keys = new Set([...Object.keys(heights), ...Object.keys(times)]);
    for (const id of keys) {
      const h = typeof heights[id] === 'number' ? (heights[id] as number) : 0;
      const t = typeof times[id] === 'number' ? (times[id] as number) : null;
      base.levels[id] = {
        bestHeightM: h,
        bestTimeSec: t,
        totalFalls: 0,
        completions: t !== null ? 1 : 0,
        bestGhost: [],
      };
    }
    return base;
  }

  if (obj.levels && typeof obj.levels === 'object') {
    const levels = obj.levels as Record<string, unknown>;
    for (const [id, entry] of Object.entries(levels)) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      base.levels[id] = {
        bestHeightM: typeof e.bestHeightM === 'number' ? e.bestHeightM : 0,
        bestTimeSec: typeof e.bestTimeSec === 'number' ? e.bestTimeSec : null,
        totalFalls: typeof e.totalFalls === 'number' ? e.totalFalls : 0,
        completions: typeof e.completions === 'number' ? e.completions : 0,
        bestGhost: Array.isArray(e.bestGhost) ? (e.bestGhost as GhostSample[]) : [],
      };
    }
  }

  return base;
}

/** Resilient localStorage save/load wrapper with versioned migration and try/catch safety. */
export class SaveSystem {
  private readonly storage: StorageLike | null;
  private memoryFallback: SaveData = createDefaultSave();

  public constructor(storage?: StorageLike | null) {
    if (storage !== undefined) {
      this.storage = storage;
    } else {
      this.storage = typeof window !== 'undefined' ? window.localStorage : null;
    }
  }

  /** Loads and migrates persisted SaveData, falling back safely on corruption or quota errors. */
  public load(): SaveData {
    if (!this.storage) return this.memoryFallback;
    try {
      const raw = this.storage.getItem(SAVE_KEY);
      if (!raw) return createDefaultSave();
      const parsed: unknown = JSON.parse(raw);
      this.memoryFallback = migrateSaveData(parsed);
      return this.memoryFallback;
    } catch {
      return this.memoryFallback;
    }
  }

  /** Persists SaveData safely inside try/catch. */
  public save(data: SaveData): void {
    this.memoryFallback = data;
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota / private-browsing write failures without crashing gameplay.
    }
  }
}
