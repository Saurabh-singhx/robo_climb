import * as THREE from 'three';
import { CONFIG } from '../core/Config';
import type { Vec3 } from '../core/EventBus';

interface AfterimageSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

/** Pooled translucent afterimage trail spawned during VOLT's air dash. */
export class DashTrails {
  public readonly root = new THREE.Group();
  private readonly geo: THREE.CapsuleGeometry;
  private readonly slots: AfterimageSlot[] = [];
  private cursor = 0;

  public constructor() {
    this.geo = new THREE.CapsuleGeometry(0.3, 0.72, 6, 12);
    for (let i = 0; i < CONFIG.fx.maxAfterimages; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#00f0ff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.slots.push({ mesh, mat, life: 0, maxLife: 0.28 });
    }
  }

  /** Spawns a fading holographic silhouette at VOLT's current position. */
  public spawn(pos: Vec3, yaw: number, colorHex = '#00f0ff'): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.slots.length;
    if (!slot) return;
    slot.mesh.position.set(pos[0], pos[1] + 0.75, pos[2]);
    slot.mesh.rotation.y = yaw;
    slot.mesh.scale.set(1, 1, 1.25);
    slot.mesh.visible = true;
    slot.mat.color.set(colorHex);
    slot.mat.opacity = 0.55;
    slot.life = slot.maxLife;
  }

  /** Fades active afterimages smoothly over time. */
  public update(dt: number): void {
    for (const s of this.slots) {
      if (s.life <= 0) continue;
      s.life = Math.max(0, s.life - dt);
      const t = s.life / s.maxLife;
      s.mat.opacity = t * 0.55;
      s.mesh.scale.setScalar(0.85 + t * 0.25);
      if (s.life === 0) s.mesh.visible = false;
    }
  }

  /** Disposes geometry and materials. */
  public dispose(): void {
    this.geo.dispose();
    for (const s of this.slots) s.mat.dispose();
  }
}
