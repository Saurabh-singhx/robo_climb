import * as THREE from 'three';
import type { SurfaceKind } from '../../core/Config';
import type { Vec3 } from '../../core/EventBus';
import { createFloorTopMaterial } from './FloorSurface';

/** Metadata registered per Rapier collider handle for fast O(1) lookup. */
export interface ColliderMetadata {
  readonly surface: SurfaceKind;
  readonly getVelocity: () => Vec3;
  readonly bounceImpulse: number;
  readonly isHazard: boolean;
  readonly onTouched: () => void;
}

/** Common interface for dynamic platform runtimes updated every fixed tick. */
export interface PlatformRuntime {
  readonly mesh: THREE.Object3D;
  update(dt: number, simTime: number, reduceFlashing: boolean): void;
  dispose(): void;
}

/** Creates a glowing neon top-edge trim box around a platform for 3D depth readability. */
export function createPlatformWithEdgeGlow(
  size: Vec3,
  bodyColor: string,
  edgeColor: string,
  emissiveIntensity = 0.65,
  opacity = 1,
  ice = false,
): {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  topMat: THREE.MeshStandardMaterial;
  edgeMat: THREE.MeshStandardMaterial;
  geometries: THREE.BufferGeometry[];
} {
  const [w, h, d] = size;
  const group = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    emissive: bodyColor,
    emissiveIntensity: 0.12,
    roughness: 0.45,
    metalness: 0.55,
    transparent: opacity < 1,
    opacity,
  });
  const topMat = createFloorTopMaterial(bodyColor, opacity, ice);
  const body = new THREE.Mesh(bodyGeo, [bodyMat, bodyMat, topMat, bodyMat, bodyMat, bodyMat]);
  group.add(body);

  const edgeGeo = new THREE.BoxGeometry(1, 1, 1);
  const edgeMat = new THREE.MeshStandardMaterial({
    color: edgeColor,
    emissive: edgeColor,
    emissiveIntensity,
    roughness: 0.2,
    transparent: opacity < 1,
    opacity,
  });
  const railSize = 0.035;
  const railY = h / 2 + railSize / 2;
  for (const z of [-d / 2, d / 2]) {
    const edge = new THREE.Mesh(edgeGeo, edgeMat);
    edge.position.set(0, railY, z);
    edge.scale.set(w + railSize, railSize, railSize);
    group.add(edge);
  }
  for (const x of [-w / 2, w / 2]) {
    const edge = new THREE.Mesh(edgeGeo, edgeMat);
    edge.position.set(x, railY, 0);
    edge.scale.set(railSize, railSize, d + railSize);
    group.add(edge);
  }

  return { group, bodyMat, topMat, edgeMat, geometries: [bodyGeo, edgeGeo] };
}
