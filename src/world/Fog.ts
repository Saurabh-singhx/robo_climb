import * as THREE from 'three';
import type { LevelPalette } from './LevelTypes';

/**
 * Exponential atmospheric fog controller that thins slightly at high altitude
 * so the neon city skyline far below stays ominously visible.
 */
export class FogController {
  public readonly fog: THREE.FogExp2;
  private readonly baseColor = new THREE.Color();
  private readonly highColor = new THREE.Color('#040510');

  public constructor(palette: LevelPalette) {
    this.baseColor.set(palette.fogColor);
    this.fog = new THREE.FogExp2(this.baseColor.getHex(), 0.0052);
  }

  /** Updates fog density and color tint smoothly with climb ratio in [0, 1]. */
  public update(heightRatio: number): void {
    const t = THREE.MathUtils.clamp(heightRatio, 0, 1);
    this.fog.color.copy(this.baseColor).lerp(this.highColor, t * 0.55);
    this.fog.density = THREE.MathUtils.lerp(0.0056, 0.0028, t);
  }
}
