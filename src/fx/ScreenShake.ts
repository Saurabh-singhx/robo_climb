import * as THREE from 'three';

/**
 * Trauma-based decaying camera shake.
 * Squared trauma curve produces punchy impacts that settle cleanly.
 */
export class ScreenShake {
  private trauma = 0;
  private enabled = true;
  private readonly offset = new THREE.Vector3();

  /** Toggles shake based on user accessibility/settings preference. */
  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.trauma = 0;
  }

  /** Adds trauma in [0, 1] scaled by landing impact or explosion strength. */
  public addTrauma(amount: number): void {
    if (!this.enabled) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Decays trauma and returns the current world-space jitter vector. */
  public update(dt: number, timeSec: number): THREE.Vector3 {
    if (!this.enabled || this.trauma <= 0.001) {
      this.offset.set(0, 0, 0);
      return this.offset;
    }
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const mag = this.trauma * this.trauma * 0.45;
    this.offset.set(
      Math.sin(timeSec * 61) * mag,
      Math.cos(timeSec * 73) * mag,
      Math.sin(timeSec * 53) * mag * 0.5,
    );
    return this.offset;
  }
}
