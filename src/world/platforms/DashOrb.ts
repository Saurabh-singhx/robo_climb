import * as THREE from 'three';
import type { Vec3 } from '../../core/EventBus';
import type { PlatformRuntime } from './types';

/** Floating collectible orb that immediately recharges VOLT's air dash. */
export class DashOrb implements PlatformRuntime {
  public readonly mesh: THREE.Group;
  private readonly pos: Vec3;
  private readonly respawnSec: number;
  private readonly core: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private cooldown = 0;

  public constructor(pos: Vec3, respawnSec: number) {
    this.pos = pos;
    this.respawnSec = respawnSec;
    this.mesh = new THREE.Group();
    this.mesh.position.set(pos[0], pos[1], pos[2]);

    const coreGeo = new THREE.OctahedronGeometry(0.42, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#00f7ff',
      emissive: '#00f7ff',
      emissiveIntensity: 1.6,
      roughness: 0.15,
    });
    this.core = new THREE.Mesh(coreGeo, coreMat);

    const ringGeo = new THREE.TorusGeometry(0.68, 0.045, 8, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.ring = new THREE.Mesh(ringGeo, ringMat);

    this.mesh.add(this.core, this.ring);
    this.geometries.push(coreGeo, ringGeo);
    this.materials.push(coreMat, ringMat);
  }

  /** Returns true if VOLT collects this orb, starting its respawn timer. */
  public tryCollect(playerPos: Vec3): boolean {
    if (this.cooldown > 0) return false;
    const dist = Math.hypot(
      playerPos[0] - this.pos[0],
      playerPos[1] + 0.7 - this.pos[1],
      playerPos[2] - this.pos[2],
    );
    if (dist <= 1.35) {
      this.cooldown = this.respawnSec;
      this.mesh.visible = false;
      return true;
    }
    return false;
  }

  /** Animates hover and spin; handles respawn countdown. */
  public update(dt: number, simTime: number): void {
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - dt);
      if (this.cooldown === 0) this.mesh.visible = true;
      return;
    }
    this.core.rotation.y = simTime * 2.6;
    this.core.rotation.x = simTime * 1.4;
    this.ring.rotation.x = simTime * 1.8;
    this.ring.rotation.y = -simTime * 2.1;
    this.mesh.position.y = this.pos[1] + Math.sin(simTime * 3.2) * 0.2;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
