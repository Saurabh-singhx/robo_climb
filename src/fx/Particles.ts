import * as THREE from 'three';
import { CONFIG } from '../core/Config';
import type { Vec3 } from '../core/EventBus';

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  color: THREE.Color;
}

/**
 * Pooled GPU-friendly particle system backed by a single InstancedMesh
 * plus an expanding shockwave ring mesh for hard landings.
 */
export class ParticleSystem {
  public readonly root = new THREE.Group();
  private readonly instanced: THREE.InstancedMesh;
  private readonly ringMesh: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly slots: ParticleSlot[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly geo: THREE.BoxGeometry;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly ringGeo: THREE.RingGeometry;
  private cursor = 0;
  private ringLife = 0;

  public constructor() {
    const max = CONFIG.fx.maxParticles;
    this.geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    this.mat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.instanced = new THREE.InstancedMesh(this.geo, this.mat, max);
    this.instanced.frustumCulled = false;

    for (let i = 0; i < max; i += 1) {
      this.slots.push({
        active: false,
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 0,
        color: new THREE.Color('#00f0ff'),
      });
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
      this.instanced.setColorAt(i, new THREE.Color('#00f0ff'));
    }
    this.instanced.instanceMatrix.needsUpdate = true;

    this.ringGeo = new THREE.RingGeometry(0.35, 0.52, 28);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: '#00f0ff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(this.ringGeo, this.ringMat);
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.visible = false;

    this.root.add(this.instanced, this.ringMesh);
  }

  /** Emits a radial burst of particles (landing dust, orb sparkles, crumble debris). */
  public burst(pos: Vec3, count: number, colorHex: string, speed = 4.5, maxLife = 0.55): void {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i += 1) {
      const slot = this.slots[this.cursor];
      this.cursor = (this.cursor + 1) % this.slots.length;
      if (!slot) continue;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      slot.active = true;
      slot.life = maxLife * (0.65 + Math.random() * 0.5);
      slot.maxLife = slot.life;
      slot.pos.set(pos[0], pos[1] + 0.15, pos[2]);
      slot.vel.set(Math.cos(angle) * spd, 1.2 + Math.random() * spd * 0.7, Math.sin(angle) * spd);
      slot.scale = 0.7 + Math.random() * 0.9;
      slot.color.copy(col);
    }
  }

  /** Triggers an expanding neon shockwave ring on hard landings or checkpoints. */
  public pulseRing(pos: Vec3, colorHex = '#00f0ff'): void {
    this.ringMesh.position.set(pos[0], pos[1] + 0.06, pos[2]);
    this.ringMesh.scale.setScalar(1);
    this.ringMat.color.set(colorHex);
    this.ringMat.opacity = 0.85;
    this.ringMesh.visible = true;
    this.ringLife = 0.42;
  }

  /** Updates all active particles and writes transforms into the InstancedMesh. */
  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.slots.length; i += 1) {
      const s = this.slots[i];
      if (!s || !s.active) continue;
      dirty = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.instanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      s.vel.y -= 12 * dt;
      s.pos.addScaledVector(s.vel, dt);
      const t = s.life / s.maxLife;
      this.dummy.position.copy(s.pos);
      this.dummy.rotation.set(s.life * 6, s.life * 4, 0);
      this.dummy.scale.setScalar(s.scale * t);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
      this.instanced.setColorAt(i, s.color);
    }
    if (dirty) {
      this.instanced.instanceMatrix.needsUpdate = true;
      if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
    }

    if (this.ringLife > 0) {
      this.ringLife = Math.max(0, this.ringLife - dt);
      const progress = 1 - this.ringLife / 0.42;
      this.ringMesh.scale.setScalar(1 + progress * 5.2);
      this.ringMat.opacity = (1 - progress) * 0.85;
      if (this.ringLife === 0) this.ringMesh.visible = false;
    }
  }

  /** Releases GPU buffers and materials. */
  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
  }
}
