import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Vec3 } from '../../core/EventBus';
import { PLATFORM_COLORS } from './PlatformColors';
import { createPlatformWithEdgeGlow, type ColliderMetadata, type PlatformRuntime } from './types';

/**
 * Kinematic oscillating platform that smoothly travels between `from` and `to`
 * and reports its instantaneous velocity so VOLT inherits carry momentum.
 */
export class MovingPlatform implements PlatformRuntime {
  public readonly mesh: THREE.Group;
  private readonly from: Vec3;
  private readonly to: Vec3;
  private readonly speed: number;
  private readonly phase: number;
  private readonly body: RAPIER.RigidBody;
  private readonly geometries: THREE.BufferGeometry[];
  private readonly materials: THREE.Material[];
  private currentVel: Vec3 = [0, 0, 0];
  private prevPos: Vec3;

  public constructor(
    from: Vec3,
    to: Vec3,
    size: Vec3,
    speed: number,
    phase: number,
    accentColor: string,
    physics: RAPIER.World,
    registerCollider: (handle: number, meta: ColliderMetadata) => void,
  ) {
    this.from = from;
    this.to = to;
    this.speed = speed;
    this.phase = phase;

    const initialT = 0.5 - 0.5 * Math.cos(phase);
    const startPos: Vec3 = [
      from[0] + (to[0] - from[0]) * initialT,
      from[1] + (to[1] - from[1]) * initialT,
      from[2] + (to[2] - from[2]) * initialT,
    ];
    this.prevPos = startPos;

    const built = createPlatformWithEdgeGlow(size, PLATFORM_COLORS.moving.body, accentColor, 0.7);
    built.topMat.color.set(PLATFORM_COLORS.moving.top);
    this.mesh = built.group;
    this.geometries = built.geometries;
    this.materials = [built.bodyMat, built.topMat, built.edgeMat];
    this.mesh.position.set(startPos[0], startPos[1], startPos[2]);

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      startPos[0],
      startPos[1],
      startPos[2],
    );
    this.body = physics.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2);
    const col = physics.createCollider(colDesc, this.body);
    registerCollider(col.handle, {
      surface: 'glass',
      getVelocity: () => this.currentVel,
      bounceImpulse: 0,
      isHazard: false,
      onTouched: () => {},
    });
  }

  /** Moves kinematic collider and mesh along the sine path and updates carry velocity. */
  public update(dt: number, simTime: number): void {
    const t = 0.5 - 0.5 * Math.cos(simTime * this.speed + this.phase);
    const nx = this.from[0] + (this.to[0] - this.from[0]) * t;
    const ny = this.from[1] + (this.to[1] - this.from[1]) * t;
    const nz = this.from[2] + (this.to[2] - this.from[2]) * t;

    if (dt > 0) {
      this.currentVel = [
        (nx - this.prevPos[0]) / dt,
        (ny - this.prevPos[1]) / dt,
        (nz - this.prevPos[2]) / dt,
      ];
    }
    this.prevPos = [nx, ny, nz];
    this.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    this.mesh.position.set(nx, ny, nz);
  }

  /** Disposes GPU resources. */
  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
