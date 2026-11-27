/**
 * Brief simulation freeze-frame controller (40–70ms) used on heavy landings
 * and checkpoint activations to emphasize kinetic impact.
 */
export class HitStop {
  private remainingSec = 0;

  /** Freezes fixed simulation updates for `durationSec`. */
  public trigger(durationSec: number): void {
    this.remainingSec = Math.max(this.remainingSec, durationSec);
  }

  /** Advances the freeze timer and returns true while simulation should remain frozen. */
  public consume(dt: number): boolean {
    if (this.remainingSec <= 0) return false;
    this.remainingSec = Math.max(0, this.remainingSec - dt);
    return true;
  }
}
