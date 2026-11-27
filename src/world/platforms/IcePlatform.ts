import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Vec3 } from '../../core/EventBus';
import { PLATFORM_COLORS } from './PlatformColors';
import { createPlatformWithEdgeGlow, type ColliderMetadata, type PlatformRuntime } from './types';

/** Low-friction crystalline ice platform that triggers Slide state. */
export class IcePlatform implements PlatformRuntime {
  public readonly mesh: THREE.Group;
  private readonly geometries: THREE.BufferGeometry[];
  private readonly materials: THREE.Material[];

  public constructor(
    pos: Vec3,
    size: Vec3,
    physics: RAPIER.World,
    registerCollider: (handle: number, meta: ColliderMetadata) => void,
  ) {
    const built = createPlatformWithEdgeGlow(
      size,
      PLATFORM_COLORS.ice.body,
      '#7ef9ff',
      0.6,
      0.88,
      true,
    );
    built.topMat.color.set(PLATFORM_COLORS.ice.top);
    built.bodyMat.roughness = 0.08;
    built.bodyMat.metalness = 0.15;
    this.mesh = built.group;
    this.geometries = built.geometries;
    this.materials = [built.bodyMat, built.topMat, built.edgeMat];
    this.mesh.position.set(pos[0], pos[1], pos[2]);

    const colDesc = RAPIER.ColliderDesc.cuboid(
      size[0] / 2,
      size[1] / 2,
      size[2] / 2,
    ).setTranslation(pos[0], pos[1], pos[2]);
    const col = physics.createCollider(colDesc);
    registerCollider(col.handle, {
      surface: 'ice',
      getVelocity: () => [0, 0, 0],
      bounceImpulse: 0,
      isHazard: false,
      onTouched: () => {},
    });
  }

  public update(): void {
    // Ice platforms are static once placed.
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
