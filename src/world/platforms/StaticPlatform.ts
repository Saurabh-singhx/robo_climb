import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { SurfaceKind } from '../../core/Config';
import type { Vec3 } from '../../core/EventBus';
import type { LevelPalette } from '../LevelTypes';
import { createFloorTopMaterial } from './FloorSurface';
import { PLATFORM_COLORS } from './PlatformColors';
import type { ColliderMetadata } from './types';

/** Definition of one static platform instance batched into StaticPlatformBatch. */
export interface StaticPlatformEntry {
  readonly pos: Vec3;
  readonly size: Vec3;
  readonly surface: Exclude<SurfaceKind, 'ice'>;
}

type StaticSurface = StaticPlatformEntry['surface'];

/**
 * Renders metal and glass bodies in separate instanced batches, with one
 * shared batch for the thin emissive perimeter rails,
 * while registering individual Rapier fixed colliders.
 */
export class StaticPlatformBatch {
  public readonly root = new THREE.Group();
  private readonly bodyGeo: THREE.BoxGeometry;
  private readonly rimGeo: THREE.BoxGeometry;
  private readonly bodyMats: THREE.MeshStandardMaterial[] = [];
  private readonly topMats: THREE.MeshStandardMaterial[] = [];
  private readonly rimMat: THREE.MeshStandardMaterial;

  public constructor(
    entries: readonly StaticPlatformEntry[],
    palette: LevelPalette,
    physics: RAPIER.World,
    registerCollider: (handle: number, meta: ColliderMetadata) => void,
  ) {
    this.bodyGeo = new THREE.BoxGeometry(1, 1, 1);
    this.rimGeo = new THREE.BoxGeometry(1, 1, 1);
    this.rimMat = new THREE.MeshStandardMaterial({
      color: palette.primary,
      emissive: palette.primary,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });

    const counts: Record<StaticSurface, number> = { metal: 0, glass: 0 };
    for (const entry of entries) counts[entry.surface] += 1;

    const bodies = {} as Record<StaticSurface, THREE.InstancedMesh>;
    for (const surface of ['metal', 'glass'] as const) {
      const finish = PLATFORM_COLORS[surface];
      const bodyMat = new THREE.MeshStandardMaterial({
        color: finish.body,
        emissive: finish.body,
        emissiveIntensity: 0.12,
        roughness: surface === 'glass' ? 0.28 : 0.48,
        metalness: surface === 'glass' ? 0.2 : 0.55,
      });
      const topMat = createFloorTopMaterial(finish.body);
      topMat.color.set(finish.top);
      if (surface === 'glass') {
        topMat.roughness = 0.25;
        topMat.metalness = 0.16;
      }
      this.bodyMats.push(bodyMat);
      this.topMats.push(topMat);
      bodies[surface] = new THREE.InstancedMesh(
        this.bodyGeo,
        [bodyMat, bodyMat, topMat, bodyMat, bodyMat, bodyMat],
        Math.max(1, counts[surface]),
      );
      bodies[surface].count = counts[surface];
    }
    const rims = new THREE.InstancedMesh(this.rimGeo, this.rimMat, Math.max(1, entries.length * 4));
    const dummy = new THREE.Object3D();
    const bodyIndices: Record<StaticSurface, number> = { metal: 0, glass: 0 };

    for (let i = 0; i < entries.length; i += 1) {
      const e = entries[i];
      if (!e) continue;
      const [x, y, z] = e.pos;
      const [w, h, d] = e.size;

      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      bodies[e.surface].setMatrixAt(bodyIndices[e.surface]++, dummy.matrix);

      const railSize = 0.035;
      const railY = y + h / 2 + railSize / 2;
      for (let side = 0; side < 4; side += 1) {
        const alongX = side < 2;
        dummy.position.set(
          x + (alongX ? 0 : ((side === 2 ? -1 : 1) * w) / 2),
          railY,
          z + (alongX ? ((side === 0 ? -1 : 1) * d) / 2 : 0),
        );
        dummy.scale.set(
          alongX ? w + railSize : railSize,
          railSize,
          alongX ? railSize : d + railSize,
        );
        dummy.updateMatrix();
        rims.setMatrixAt(i * 4 + side, dummy.matrix);
      }

      const colDesc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z);
      const col = physics.createCollider(colDesc);
      registerCollider(col.handle, {
        surface: e.surface,
        getVelocity: () => [0, 0, 0],
        bounceImpulse: 0,
        isHazard: false,
        onTouched: () => {},
      });
    }

    rims.count = entries.length * 4;
    bodies.metal.instanceMatrix.needsUpdate = true;
    bodies.glass.instanceMatrix.needsUpdate = true;
    rims.instanceMatrix.needsUpdate = true;
    this.root.add(bodies.metal, bodies.glass, rims);
  }

  /** Releases shared instanced GPU geometries and materials. */
  public dispose(): void {
    this.bodyGeo.dispose();
    this.rimGeo.dispose();
    for (const mat of this.bodyMats) mat.dispose();
    for (const mat of this.topMats) mat.dispose();
    this.rimMat.dispose();
  }
}
