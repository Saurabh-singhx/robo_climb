import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Vec3 } from '../../core/EventBus';
import { PLATFORM_COLORS } from './PlatformColors';
import { createPlatformWithEdgeGlow, type ColliderMetadata, type PlatformRuntime } from './types';

/**
 * Checkpoint beacon platform (or rage-bait fake checkpoint with subtle flicker tell).
 * Also serves as the summit Goal beacon when `isGoal = true`.
 */
export class CheckpointPlatform implements PlatformRuntime {
  public readonly mesh: THREE.Group;
  public readonly order: number;
  public readonly isFake: boolean;
  public readonly isGoal: boolean;
  public readonly respawnPos: Vec3;

  private readonly center: Vec3;
  private readonly half: Vec3;
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[];
  private readonly materials: THREE.Material[];
  private activated = false;

  public constructor(
    pos: Vec3,
    size: Vec3,
    order: number,
    isFake: boolean,
    isGoal: boolean,
    physics: RAPIER.World,
    registerCollider: (handle: number, meta: ColliderMetadata) => void,
  ) {
    this.center = pos;
    this.half = [size[0] / 2, size[1] / 2, size[2] / 2];
    this.order = order;
    this.isFake = isFake;
    this.isGoal = isGoal;
    this.respawnPos = [pos[0], pos[1] + size[1] / 2 + 0.25, pos[2]];

    const edgeColor = isGoal ? '#ffb800' : isFake ? '#32e6c8' : '#00f0ff';
    const finish = isGoal ? PLATFORM_COLORS.goal : PLATFORM_COLORS.checkpoint;
    const built = createPlatformWithEdgeGlow(size, finish.body, edgeColor, isGoal ? 0.8 : 0.6);
    built.topMat.color.set(finish.top);
    this.mesh = built.group;
    this.geometries = built.geometries;
    this.materials = [built.bodyMat, built.topMat, built.edgeMat];
    this.mesh.position.set(pos[0], pos[1], pos[2]);

    const ringGeo = new THREE.TorusGeometry(Math.min(size[0], size[2]) * 0.36, 0.08, 10, 28);
    this.ringMat = new THREE.MeshStandardMaterial({
      color: edgeColor,
      emissive: edgeColor,
      emissiveIntensity: 0.7,
    });
    this.ring = new THREE.Mesh(ringGeo, this.ringMat);
    this.ring.position.y = size[1] / 2 + 1.3;
    this.mesh.add(this.ring);
    this.geometries.push(ringGeo);
    this.materials.push(this.ringMat);

    const colDesc = RAPIER.ColliderDesc.cuboid(
      size[0] / 2,
      size[1] / 2,
      size[2] / 2,
    ).setTranslation(pos[0], pos[1], pos[2]);
    const col = physics.createCollider(colDesc);
    registerCollider(col.handle, {
      surface: 'glass',
      getVelocity: () => [0, 0, 0],
      bounceImpulse: 0,
      isHazard: false,
      onTouched: () => {},
    });
  }

  /** Returns true the first time VOLT enters the beacon volume. */
  public checkTrigger(playerPos: Vec3): boolean {
    if (this.activated) return false;
    const dx = Math.abs(playerPos[0] - this.center[0]);
    const dz = Math.abs(playerPos[2] - this.center[2]);
    const dy = playerPos[1] - (this.center[1] + this.half[1]);
    if (dx <= this.half[0] + 0.2 && dz <= this.half[2] + 0.2 && dy >= -0.4 && dy <= 2.6) {
      this.activated = true;
      if (this.isFake) {
        this.ringMat.color.set('#ff3b5c');
        this.ringMat.emissive.set('#ff3b5c');
      } else {
        this.ringMat.color.set('#39ff14');
        this.ringMat.emissive.set('#39ff14');
      }
      return true;
    }
    return false;
  }

  /** Spins the holographic beacon ring; flickers subtly if this is a fake checkpoint. */
  public update(_dt: number, simTime: number, reduceFlashing: boolean): void {
    this.ring.rotation.y = simTime * (this.isGoal ? 2.2 : 1.4);
    this.ring.position.y = this.half[1] + 1.3 + Math.sin(simTime * 2.5) * 0.16;
    if (this.isFake && !this.activated) {
      const glitch = Math.sin(simTime * (reduceFlashing ? 3 : 16)) > 0.85;
      this.ringMat.emissiveIntensity = glitch ? 0.2 : 0.65;
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
