import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Vec3 } from '../../core/EventBus';
import type { ColliderMetadata, PlatformRuntime } from './types';

/** Kinematic spinning neon hazard bar that sweeps VOLT off platforms. */
export class RotatingBar implements PlatformRuntime {
  public readonly mesh: THREE.Group;
  private readonly body: RAPIER.RigidBody;
  private readonly speedRad: number;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly quat = new THREE.Quaternion();
  private readonly upAxis = new THREE.Vector3(0, 1, 0);

  public constructor(
    pos: Vec3,
    length: number,
    radius: number,
    speedRad: number,
    physics: RAPIER.World,
    registerCollider: (handle: number, meta: ColliderMetadata) => void,
  ) {
    this.speedRad = speedRad;
    this.mesh = new THREE.Group();
    this.mesh.position.set(pos[0], pos[1], pos[2]);

    const barGeo = new THREE.CylinderGeometry(radius, radius, length, 12);
    barGeo.rotateZ(Math.PI / 2);
    const barMat = new THREE.MeshStandardMaterial({
      color: '#ff2442',
      emissive: '#ff2442',
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    const hubGeo = new THREE.CylinderGeometry(radius * 1.9, radius * 1.9, radius * 2.4, 14);
    const hubMat = new THREE.MeshStandardMaterial({ color: '#1b1d2e', metalness: 0.7 });

    this.mesh.add(new THREE.Mesh(barGeo, barMat), new THREE.Mesh(hubGeo, hubMat));
    this.geometries.push(barGeo, hubGeo);
    this.materials.push(barMat, hubMat);

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      pos[0],
      pos[1],
      pos[2],
    );
    this.body = physics.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(length / 2, radius, radius);
    const col = physics.createCollider(colDesc, this.body);
    registerCollider(col.handle, {
      surface: 'metal',
      getVelocity: () => [0, 0, 0],
      bounceImpulse: 0,
      isHazard: true,
      onTouched: () => {},
    });
  }

  /** Rotates the kinematic bar smoothly around Y. */
  public update(_dt: number, simTime: number): void {
    const angle = simTime * this.speedRad;
    this.mesh.rotation.y = angle;
    this.quat.setFromAxisAngle(this.upAxis, angle);
    this.body.setNextKinematicRotation({
      x: this.quat.x,
      y: this.quat.y,
      z: this.quat.z,
      w: this.quat.w,
    });
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
