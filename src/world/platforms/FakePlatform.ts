import * as THREE from 'three';
import type { EventBus, Vec3 } from '../../core/EventBus';
import { PLATFORM_COLORS } from './PlatformColors';
import { createPlatformWithEdgeGlow, type PlatformRuntime } from './types';

/**
 * Rage-bait holographic fake platform.
 * Fair visual tell: subtle periodic opacity/emissive micro-flicker.
 * Turns intangible and plays a comedic "bloop" when VOLT steps through it.
 */
export class FakePlatform implements PlatformRuntime {
  public readonly mesh: THREE.Group;
  private readonly pos: Vec3;
  private readonly half: Vec3;
  private readonly bus: EventBus;
  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly topMat: THREE.MeshStandardMaterial;
  private readonly edgeMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[];
  private revealed = false;
  private resetTimer = 0;

  public constructor(pos: Vec3, size: Vec3, primaryColor: string, bus: EventBus) {
    this.pos = pos;
    this.half = [size[0] / 2, size[1] / 2, size[2] / 2];
    this.bus = bus;

    const built = createPlatformWithEdgeGlow(
      size,
      PLATFORM_COLORS.fake.body,
      primaryColor,
      0.55,
      0.86,
    );
    built.topMat.color.set(PLATFORM_COLORS.fake.top);
    this.mesh = built.group;
    this.bodyMat = built.bodyMat;
    this.topMat = built.topMat;
    this.edgeMat = built.edgeMat;
    this.geometries = built.geometries;
    this.mesh.position.set(pos[0], pos[1], pos[2]);
  }

  /** Checks if VOLT intersected this hologram and triggers the reveal bloop. */
  public checkOverlap(playerPos: Vec3): void {
    if (this.revealed) return;
    const dx = Math.abs(playerPos[0] - this.pos[0]);
    const dy = Math.abs(playerPos[1] - this.pos[1]);
    const dz = Math.abs(playerPos[2] - this.pos[2]);
    if (dx <= this.half[0] + 0.3 && dy <= this.half[1] + 0.6 && dz <= this.half[2] + 0.3) {
      this.revealed = true;
      this.resetTimer = 4.0;
      this.bodyMat.opacity = 0.12;
      this.topMat.opacity = 0.12;
      this.edgeMat.opacity = 0.18;
      this.bus.emit('platform:fakeReveal', { pos: this.pos });
    }
  }

  /** Animates subtle readable flicker tell (toned down when reduceFlashing is on). */
  public update(dt: number, simTime: number, reduceFlashing: boolean): void {
    if (this.revealed) {
      this.resetTimer -= dt;
      if (this.resetTimer <= 0) {
        this.revealed = false;
        this.bodyMat.opacity = 0.86;
        this.topMat.opacity = 0.86;
        this.edgeMat.opacity = 0.86;
      }
      return;
    }
    const pulse = Math.sin(simTime * (reduceFlashing ? 2.5 : 14));
    const flicker = pulse > 0.82 ? (reduceFlashing ? 0.72 : 0.45) : 0.86;
    this.bodyMat.opacity = flicker;
    this.topMat.opacity = flicker;
    this.edgeMat.emissiveIntensity = pulse > 0.82 ? 0.2 : 0.55;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    this.bodyMat.dispose();
    this.topMat.dispose();
    this.edgeMat.dispose();
  }
}
