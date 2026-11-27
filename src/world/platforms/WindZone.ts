import * as THREE from 'three';
import type { Vec3 } from '../../core/EventBus';
import type { PlatformRuntime } from './types';

/** Visible translucent wind tunnel volume applying lateral force to VOLT. */
export class WindZone implements PlatformRuntime {
  public readonly mesh: THREE.Group;
  public readonly pos: Vec3;
  public readonly half: Vec3;
  public readonly force: Vec3;
  private readonly streaks: THREE.Mesh[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  public constructor(pos: Vec3, size: Vec3, force: Vec3) {
    this.pos = pos;
    this.half = [size[0] / 2, size[1] / 2, size[2] / 2];
    this.force = force;
    this.mesh = new THREE.Group();
    this.mesh.position.set(pos[0], pos[1], pos[2]);

    const boxGeo = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const boxMat = new THREE.MeshBasicMaterial({
      color: '#5ce1e6',
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh.add(new THREE.Mesh(boxGeo, boxMat));
    this.geometries.push(boxGeo);
    this.materials.push(boxMat);

    const streakGeo = new THREE.BoxGeometry(1.6, 0.04, 0.04);
    const streakMat = new THREE.MeshBasicMaterial({
      color: '#9bf6ff',
      transparent: true,
      opacity: 0.45,
    });
    this.geometries.push(streakGeo);
    this.materials.push(streakMat);

    const angle = Math.atan2(force[2], force[0]);
    for (let i = 0; i < 8; i += 1) {
      const m = new THREE.Mesh(streakGeo, streakMat);
      m.rotation.y = -angle;
      m.position.set(
        ((i % 4) - 1.5) * (size[0] * 0.22),
        ((i % 3) - 1) * (size[1] * 0.28),
        (Math.floor(i / 4) - 0.5) * (size[2] * 0.4),
      );
      this.mesh.add(m);
      this.streaks.push(m);
    }
  }

  /** Returns force vector if `point` lies inside this wind volume. */
  public sample(point: Vec3): Vec3 | null {
    if (
      Math.abs(point[0] - this.pos[0]) <= this.half[0] &&
      Math.abs(point[1] - this.pos[1]) <= this.half[1] &&
      Math.abs(point[2] - this.pos[2]) <= this.half[2]
    ) {
      return this.force;
    }
    return null;
  }

  /** Computes normalized proximity in [0, 1] for directional wind audio. */
  public proximity(point: Vec3): number {
    const dx = Math.max(0, Math.abs(point[0] - this.pos[0]) - this.half[0]);
    const dy = Math.max(0, Math.abs(point[1] - this.pos[1]) - this.half[1]);
    const dz = Math.max(0, Math.abs(point[2] - this.pos[2]) - this.half[2]);
    const dist = Math.hypot(dx, dy, dz);
    return Math.max(0, 1 - dist / 14);
  }

  /** Animates directional wind streaks flowing across the volume. */
  public update(dt: number): void {
    const speed = Math.hypot(this.force[0], this.force[2]) * 0.5;
    const dirX = speed > 0.01 ? this.force[0] / Math.hypot(this.force[0], this.force[2]) : 1;
    const dirZ = speed > 0.01 ? this.force[2] / Math.hypot(this.force[0], this.force[2]) : 0;
    for (const s of this.streaks) {
      s.position.x += dirX * speed * dt;
      s.position.z += dirZ * speed * dt;
      if (s.position.x > this.half[0]) s.position.x = -this.half[0];
      if (s.position.x < -this.half[0]) s.position.x = this.half[0];
      if (s.position.z > this.half[2]) s.position.z = -this.half[2];
      if (s.position.z < -this.half[2]) s.position.z = this.half[2];
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
