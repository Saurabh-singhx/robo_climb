import { CONFIG } from '../core/Config';
import type { GhostSample } from './SaveSystem';

/**
 * Pure sampled position/yaw recorder and linear-interpolated playback engine
 * for racing against your personal best ghost run.
 */
export class GhostRecorder {
  private samples: GhostSample[] = [];
  private replayData: readonly GhostSample[] = [];
  private nextSampleTime = 0;
  private readonly sampleIntervalSec: number;

  public constructor(sampleHz: number = CONFIG.perf.ghostSampleHz) {
    this.sampleIntervalSec = 1 / Math.max(1, sampleHz);
  }

  /** Clears recorded samples and loads the saved best ghost for playback. */
  public reset(bestGhost: readonly GhostSample[]): void {
    this.samples = [];
    this.replayData = bestGhost;
    this.nextSampleTime = 0;
  }

  /** Captures VOLT's transform at the configured sample cadence. */
  public record(runTimeSec: number, x: number, y: number, z: number, yaw: number): void {
    if (runTimeSec < this.nextSampleTime) return;
    this.nextSampleTime = runTimeSec + this.sampleIntervalSec;
    this.samples.push({
      t: Math.round(runTimeSec * 100) / 100,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      z: Math.round(z * 100) / 100,
      yaw: Math.round(yaw * 100) / 100,
    });
  }

  /** Returns all samples recorded during the current attempt. */
  public getRecordedSamples(): GhostSample[] {
    return this.samples.slice();
  }

  /** Samples the saved best ghost at `runTimeSec` via linear interpolation. */
  public sampleReplay(runTimeSec: number): { x: number; y: number; z: number; yaw: number } | null {
    const data = this.replayData;
    if (data.length === 0) return null;
    const first = data[0];
    const last = data[data.length - 1];
    if (!first || !last) return null;
    if (runTimeSec <= first.t) return { x: first.x, y: first.y, z: first.z, yaw: first.yaw };
    if (runTimeSec >= last.t) return { x: last.x, y: last.y, z: last.z, yaw: last.yaw };

    // Binary search for bracketing samples.
    let lo = 0;
    let hi = data.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      const sample = data[mid];
      if (sample && sample.t <= runTimeSec) lo = mid;
      else hi = mid;
    }

    const a = data[lo];
    const b = data[hi];
    if (!a || !b) return null;
    const span = Math.max(0.0001, b.t - a.t);
    const alpha = Math.max(0, Math.min(1, (runTimeSec - a.t) / span));
    return {
      x: a.x + (b.x - a.x) * alpha,
      y: a.y + (b.y - a.y) * alpha,
      z: a.z + (b.z - a.z) * alpha,
      yaw: a.yaw + (b.yaw - a.yaw) * alpha,
    };
  }
}
