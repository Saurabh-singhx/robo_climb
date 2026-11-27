import { CONFIG } from './Config';

/**
 * Fixed-timestep accumulator clock (60 Hz) with render interpolation alpha.
 * Clamps huge frame deltas (e.g., tab switches) to prevent physics spiral of death.
 */
export class Clock {
  private accumulator = 0;
  private lastTimeMs: number | null = null;
  private elapsedSec = 0;
  public readonly fixedDt: number;

  public constructor(fixedDt: number = CONFIG.sim.fixedDt) {
    this.fixedDt = fixedDt;
  }

  /** Resets timing state when starting or unpausing a run. */
  public reset(nowMs?: number): void {
    this.accumulator = 0;
    this.lastTimeMs = nowMs ?? null;
  }

  /**
   * Advances the clock by the elapsed frame time and invokes `stepFn`
   * for each fixed simulation tick. Returns interpolation alpha in [0, 1).
   */
  public tick(nowMs: number, stepFn: (dt: number) => void): { alpha: number; frameDt: number } {
    if (this.lastTimeMs === null) {
      this.lastTimeMs = nowMs;
      return { alpha: 0, frameDt: 0 };
    }
    const rawDt = Math.max(0, (nowMs - this.lastTimeMs) / 1000);
    this.lastTimeMs = nowMs;
    const frameDt = Math.min(rawDt, CONFIG.sim.maxFrameDt);
    this.accumulator += frameDt;

    while (this.accumulator >= this.fixedDt) {
      stepFn(this.fixedDt);
      this.accumulator -= this.fixedDt;
      this.elapsedSec += this.fixedDt;
    }

    return { alpha: this.accumulator / this.fixedDt, frameDt };
  }

  /** Total simulated seconds accumulated since creation. */
  public get simTime(): number {
    return this.elapsedSec;
  }
}
