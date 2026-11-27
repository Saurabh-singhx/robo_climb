import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Vec3 } from '../../core/EventBus';
import { PLATFORM_COLORS } from './PlatformColors';
import { createPlatformWithEdgeGlow, type ColliderMetadata, type PlatformRuntime } from './types';

/** High-impulse neon jump pad with spring compression visual feedback. */
export class BouncePad implements PlatformRuntime {
  public readonly mesh: THREE.Group;
  private readonly ring: THREE.Mesh;
  private readonly baseRingY: number;
  private readonly geometries: THREE.BufferGeometry[];
  private readonly materials: THREE.Material[];
  private pulse = 0;

  public constructor(
    pos: Vec3,
    size: Vec3,
    impulse: number,
    physics: RAPIER.World,
    registerCollider: (handle: number, meta: ColliderMetadata) => void,
  ) {
    const built = createPlatformWithEdgeGlow(size, PLATFORM_COLORS.bounce.body, '#39ff14', 0.65);
    built.topMat.color.set(PLATFORM_COLORS.bounce.top);
    this.mesh = built.group;
    this.geometries = built.geometries;
    this.materials = [built.bodyMat, built.topMat, built.edgeMat];
    this.mesh.position.set(pos[0], pos[1], pos[2]);

    const ringGeo = new THREE.TorusGeometry(Math.min(size[0], size[2]) * 0.34, 0.07, 8, 24);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#39ff14',
      emissive: '#39ff14',
      emissiveIntensity: 0.7,
    });
    this.baseRingY = size[1] / 2 + 0.065;
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = this.baseRingY;
    this.mesh.add(this.ring);
    this.geometries.push(ringGeo);
    this.materials.push(ringMat);

    const colDesc = RAPIER.ColliderDesc.cuboid(
      size[0] / 2,
      size[1] / 2,
      size[2] / 2,
    ).setTranslation(pos[0], pos[1], pos[2]);
    const col = physics.createCollider(colDesc);
    registerCollider(col.handle, {
      surface: 'metal',
      getVelocity: () => [0, 0, 0],
      bounceImpulse: impulse,
      isHazard: false,
      onTouched: () => {
        this.pulse = 1;
      },
    });
  }

  /** Animates glowing spring ring bounce feedback. */
  public update(dt: number, simTime: number): void {
    this.pulse = Math.max(0, this.pulse - dt * 4);
    const lift = 0.04 * Math.sin(simTime * 5) + this.pulse * 0.25;
    this.ring.position.y = this.baseRingY + lift;
    const s = 1 + this.pulse * 0.22;
    this.ring.scale.set(s, s, 1);
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
