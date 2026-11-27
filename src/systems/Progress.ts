import { CONFIG } from '../core/Config';
import type { EventBus } from '../core/EventBus';
import {
  createEmptyLevelStats,
  type GhostSample,
  type LevelStats,
  type SaveData,
  type SaveSystem,
} from './SaveSystem';

/**
 * Tracks active run timer, current/best height, fall count, checkpoints,
 * and 100m height milestones, persisting updates through SaveSystem.
 */
export class ProgressTracker {
  public levelId = 'level01';
  public runTimeSec = 0;
  public currentHeightM = 0;
  public runBestHeightM = 0;
  public runFalls = 0;
  public activeCheckpointOrder = 0;

  private readonly saveSystem: SaveSystem;
  private readonly bus: EventBus;
  private saveData: SaveData;
  private lastMilestoneM = 0;

  public constructor(saveSystem: SaveSystem, bus: EventBus) {
    this.saveSystem = saveSystem;
    this.bus = bus;
    this.saveData = saveSystem.load();
  }

  /** Returns the full persisted SaveData reference. */
  public getSave(): SaveData {
    return this.saveData;
  }

  /** Returns stats for a specific level (creating an empty record if unseen). */
  public getLevelStats(levelId: string): LevelStats {
    let stats = this.saveData.levels[levelId];
    if (!stats) {
      stats = createEmptyLevelStats();
      this.saveData.levels[levelId] = stats;
    }
    return stats;
  }

  /** Resets active run metrics when starting or restarting a level. */
  public startRun(levelId: string): void {
    this.levelId = levelId;
    this.runTimeSec = 0;
    this.currentHeightM = 0;
    this.runBestHeightM = 0;
    this.runFalls = 0;
    this.activeCheckpointOrder = 0;
    this.lastMilestoneM = 0;
    this.saveData.lastLevelId = levelId;
    this.saveSystem.save(this.saveData);
  }

  /** Updates speedrun clock, current/best height, and emits 100m milestone events. */
  public update(dt: number, playerY: number): void {
    this.runTimeSec += dt;
    this.currentHeightM = Math.max(0, playerY);
    if (this.currentHeightM > this.runBestHeightM) {
      this.runBestHeightM = this.currentHeightM;
    }

    const stats = this.getLevelStats(this.levelId);
    if (this.currentHeightM > stats.bestHeightM) {
      stats.bestHeightM = Math.round(this.currentHeightM * 10) / 10;
    }

    const milestone =
      Math.floor(this.currentHeightM / CONFIG.perf.milestoneIntervalM) *
      CONFIG.perf.milestoneIntervalM;
    if (milestone >= CONFIG.perf.milestoneIntervalM && milestone > this.lastMilestoneM) {
      this.lastMilestoneM = milestone;
      this.bus.emit('milestone:reached', { meters: milestone });
    }
  }

  /** Records a fall or respawn and persists updated fall counts. */
  public recordFall(): void {
    this.runFalls += 1;
    const stats = this.getLevelStats(this.levelId);
    stats.totalFalls += 1;
    this.saveSystem.save(this.saveData);
  }

  /** Records a reached checkpoint order. */
  public recordCheckpoint(order: number): void {
    this.activeCheckpointOrder = Math.max(this.activeCheckpointOrder, order);
    this.saveSystem.save(this.saveData);
  }

  /** Finalizes a completed climb, updates personal best time & ghost, and saves. */
  public recordCompletion(ghostSamples: GhostSample[]): { isNewBest: boolean } {
    const stats = this.getLevelStats(this.levelId);
    stats.completions += 1;
    const isNewBest = stats.bestTimeSec === null || this.runTimeSec < stats.bestTimeSec;
    if (isNewBest) {
      stats.bestTimeSec = Math.round(this.runTimeSec * 100) / 100;
      stats.bestGhost = ghostSamples;
    }
    this.saveSystem.save(this.saveData);
    return { isNewBest };
  }

  /** Persists updated user settings immediately. */
  public saveSettings(settings: SaveData['settings']): void {
    this.saveData.settings = settings;
    this.saveSystem.save(this.saveData);
    this.bus.emit('settings:changed', { settings });
  }
}
