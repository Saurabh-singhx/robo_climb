import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { EventBus, Vec3 } from '../../core/EventBus';
import { PLATFORM_COLORS } from './PlatformColors';
import { createPlatformWithEdgeGlow, type ColliderMetadata, type PlatformRuntime } from './types';

/**
 * Timed crumbling platform: vibrates when VOLT lands, shatters after `delaySec`,
 * and reforms after `respawnSec`.
 */
export class CrumblePlatform implements PlatformRuntime {
  public readonly mesh: THREE.Group;
  private readonly origin: Vec3;
  private readonly delaySec: number;
  private readonly respawnSec: number;
  private readonly collider: RAPIER.Collider;
  private readonly bus: EventBus;
  private readonly geometries: THREE.BufferGeometry[];
  private readonly materials: THREE.Material[];
  private state: 'solid' | 'shaking' | 'broken' = 'solid';
  private timer = 0;

  public constructor(
    pos: Vec3,
    size: Vec3,
    delaySec: number,
    respawnSec: number,
    physics: RAPIER.World,
    bus: EventBus,
    registerCollider: (handle: number, meta: ColliderMetadata) => void,
  ) {
    this.origin = pos;
    this.delaySec = delaySec;
    this.respawnSec = respawnSec;
    this.bus = bus;

    const built = createPlatformWithEdgeGlow(size, PLATFORM_COLORS.crumble.body, '#ff6b35', 1.8);
    built.topMat.color.set(PLATFORM_COLORS.crumble.top);
    this.mesh = built.group;
    this.geometries = built.geometries;
    this.materials = [built.bodyMat, built.topMat, built.edgeMat];
    this.mesh.position.set(pos[0], pos[1], pos[2]);

    const colDesc = RAPIER.ColliderDesc.cuboid(
      size[0] / 2,
      size[1] / 2,
      size[2] / 2,
    ).setTranslation(pos[0], pos[1], pos[2]);
    this.collider = physics.createCollider(colDesc);
    registerCollider(this.collider.handle, {
      surface: 'metal',
      getVelocity: () => [0, 0, 0],
      bounceImpulse: 0,
      isHazard: false,
      onTouched: () => this.trigger(),
    });
  }

  /** Starts the crumble countdown on first player touch. */
  public trigger(): void {
    if (this.state !== 'solid') return;
    this.state = 'shaking';
    this.timer = this.delaySec;
    this.bus.emit('platform:crumbleStart', { pos: this.origin });
  }

  /** Updates vibration, break transition, and respawn timer. */
  public update(dt: number, simTime: number): void {
    if (this.state === 'shaking') {
      this.timer -= dt;
      const shake = 0.08 * Math.sin(simTime * 55);
      this.mesh.position.set(this.origin[0] + shake, this.origin[1], this.origin[2] - shake);
      if (this.timer <= 0) {
        this.state = 'broken';
        this.timer = this.respawnSec;
        this.mesh.visible = false;
        this.collider.setEnabled(false);
        this.bus.emit('platform:crumbleBreak', { pos: this.origin });
      }
    } else if (this.state === 'broken') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'solid';
        this.mesh.visible = true;
        this.mesh.position.set(this.origin[0], this.origin[1], this.origin[2]);
        this.collider.setEnabled(true);
      }
    }
  }

  /** Disposes GPU resources. */
  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
