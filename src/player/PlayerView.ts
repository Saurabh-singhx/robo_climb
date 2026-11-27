import * as THREE from 'three';
import type { PlayerStateName } from '../core/EventBus';

/** Visor eye expression modes for VOLT. */
export type EyeExpression = 'normal' | 'happy' | 'surprised' | 'dead';

/**
 * Procedural 3D mesh and animation controller for VOLT.
 * Uses only Three.js primitives, spring-driven antenna, dynamic visor eyes,
 * squash/stretch, death shatter cubes, and a ground-projected blob shadow.
 */
export class PlayerView {
  public readonly root = new THREE.Group();
  public readonly blobShadow: THREE.Mesh;

  private readonly rig = new THREE.Group();
  private readonly torso: THREE.Mesh;
  private readonly head: THREE.Group;
  private readonly leftArm: THREE.Mesh;
  private readonly rightArm: THREE.Mesh;
  private readonly leftLeg: THREE.Mesh;
  private readonly rightLeg: THREE.Mesh;
  private readonly antennaPivot = new THREE.Group();
  private readonly antennaTipMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly eyeMat: THREE.MeshBasicMaterial;
  private readonly leftEye: THREE.Group;
  private readonly rightEye: THREE.Group;
  private readonly shatterCubes: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
  private readonly shatterGroup = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly antennaOffset = new THREE.Vector2(0, 0);
  private readonly antennaVel = new THREE.Vector2(0, 0);
  private squashY = 1;
  private squashVel = 0;
  private runPhase = 0;
  private blinkTimer = 2.4;
  private happyTimer = 0;
  private animTime = 0;
  private shattered = false;
  private readonly lowColor = new THREE.Color('#00f0ff');
  private readonly highColor = new THREE.Color('#ff2bd6');
  private readonly accentColor = new THREE.Color();
  private readonly whiteColor = new THREE.Color('#ffffff');

  public constructor(isGhost = false) {
    const opacity = isGhost ? 0.34 : 1;
    const transparent = isGhost;

    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: isGhost ? '#22d3ee' : '#a43e83',
        roughness: 0.38,
        metalness: 0.55,
        transparent,
        opacity,
      }),
    );

    this.accentMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#00f0ff',
        emissive: '#00f0ff',
        emissiveIntensity: isGhost ? 0.3 : 0.5,
        roughness: 0.25,
        metalness: 0.2,
        transparent,
        opacity,
      }),
    );

    const visorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#050814',
        roughness: 0.08,
        metalness: 0.9,
        transparent,
        opacity: isGhost ? 0.45 : 1,
      }),
    );

    this.eyeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#00f7ff',
        transparent,
        opacity,
      }),
    );

    this.antennaTipMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#00f0ff',
        emissive: '#00f0ff',
        emissiveIntensity: isGhost ? 0.3 : 0.55,
        transparent,
        opacity,
      }),
    );

    // Rounded capsule torso with glowing chest rim.
    this.torso = new THREE.Mesh(
      this.trackGeo(new THREE.CapsuleGeometry(0.28, 0.34, 8, 16)),
      bodyMat,
    );
    this.torso.position.y = 0.62;
    this.rig.add(this.torso);

    const chestRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.29, 0.025, 8, 24)),
      this.accentMat,
    );
    chestRing.rotation.x = Math.PI / 2;
    chestRing.position.y = 0.04;
    this.torso.add(chestRing);

    // Oversized head + dark glass visor + neon rim.
    this.head = new THREE.Group();
    this.head.position.y = 1.18;
    const skull = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.62, 0.48, 0.52)), bodyMat);
    this.head.add(skull);

    const headRim = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.65, 0.05, 0.55)),
      this.accentMat,
    );
    headRim.position.y = -0.22;
    this.head.add(headRim);

    const visor = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.52, 0.28, 0.08)), visorMat);
    visor.position.set(0, 0.01, 0.24);
    this.head.add(visor);

    this.leftEye = this.createEyeGroup(-0.13);
    this.rightEye = this.createEyeGroup(0.13);
    this.head.add(this.leftEye, this.rightEye);

    // Spring-physics antenna on top of head.
    this.antennaPivot.position.set(0, 0.24, 0);
    const stalk = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.018, 0.024, 0.26, 8)),
      bodyMat,
    );
    stalk.position.y = 0.13;
    const tip = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.055, 10, 10)),
      this.antennaTipMat,
    );
    tip.position.y = 0.28;
    this.antennaPivot.add(stalk, tip);
    this.head.add(this.antennaPivot);
    this.rig.add(this.head);

    // Stubby arms & legs.
    const limbGeo = this.trackGeo(new THREE.CapsuleGeometry(0.085, 0.22, 6, 10));
    this.leftArm = new THREE.Mesh(limbGeo, bodyMat);
    this.rightArm = new THREE.Mesh(limbGeo, bodyMat);
    this.leftArm.position.set(-0.38, 0.66, 0);
    this.rightArm.position.set(0.38, 0.66, 0);

    this.leftLeg = new THREE.Mesh(limbGeo, bodyMat);
    this.rightLeg = new THREE.Mesh(limbGeo, bodyMat);
    this.leftLeg.position.set(-0.15, 0.22, 0);
    this.rightLeg.position.set(0.15, 0.22, 0);

    this.rig.add(this.leftArm, this.rightArm, this.leftLeg, this.rightLeg);
    this.root.add(this.rig);

    // Death shatter cubes (hidden until Dead state).
    const cubeGeo = this.trackGeo(new THREE.BoxGeometry(0.18, 0.18, 0.18));
    for (let i = 0; i < 12; i += 1) {
      const m = new THREE.Mesh(cubeGeo, i % 3 === 0 ? this.accentMat : bodyMat);
      this.shatterGroup.add(m);
      this.shatterCubes.push({ mesh: m, vel: new THREE.Vector3() });
    }
    this.shatterGroup.visible = false;
    this.root.add(this.shatterGroup);

    // Soft blob shadow rendered beneath VOLT for 3D jump depth readability.
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: isGhost ? 0 : 0.48,
        depthWrite: false,
      }),
    );
    this.blobShadow = new THREE.Mesh(this.trackGeo(new THREE.CircleGeometry(0.46, 20)), shadowMat);
    this.blobShadow.rotation.x = -Math.PI / 2;
    this.blobShadow.visible = !isGhost;
  }

  /** Triggers squash-and-stretch impulse (negative = squash on land, positive = stretch on jump). */
  public pulseSquash(amount: number): void {
    this.squashY = THREE.MathUtils.clamp(1 + amount, 0.55, 1.45);
    this.squashVel = 0;
  }

  /** Briefly displays happy eyes (e.g. on checkpoint reach). */
  public celebrate(): void {
    this.happyTimer = 1.6;
  }

  /** Updates procedural animation, visor eyes, height accent color, and antenna spring. */
  public update(
    dt: number,
    state: PlayerStateName,
    vx: number,
    vy: number,
    vz: number,
    heightM: number,
    levelHeightM: number,
    facingYaw: number,
  ): void {
    // Shift emissive accent smoothly from cyan (low) to magenta (high).
    const hRatio = THREE.MathUtils.clamp(heightM / Math.max(40, levelHeightM), 0, 1);
    this.accentColor.copy(this.lowColor).lerp(this.highColor, hRatio);
    this.accentMat.color.copy(this.accentColor);
    this.accentMat.emissive.copy(this.accentColor);
    this.antennaTipMat.color.copy(this.accentColor);
    this.antennaTipMat.emissive.copy(this.accentColor);
    this.eyeMat.color.copy(this.accentColor).lerp(this.whiteColor, 0.35);

    this.root.rotation.y = facingYaw;
    this.animTime += dt;

    // Handle shatter animation on death.
    if (state === 'dead') {
      if (!this.shattered) this.startShatter();
      for (const cube of this.shatterCubes) {
        cube.vel.y -= 18 * dt;
        cube.mesh.position.addScaledVector(cube.vel, dt);
        cube.mesh.rotation.x += 6 * dt;
        cube.mesh.rotation.y += 5 * dt;
      }
      this.setExpression('dead');
      return;
    } else if (this.shattered) {
      this.shattered = false;
      this.rig.visible = true;
      this.shatterGroup.visible = false;
    }

    // Spring-damper for squash and stretch.
    const kSquash = 180;
    const dSquash = 16;
    this.squashVel += ((1 - this.squashY) * kSquash - this.squashVel * dSquash) * dt;
    this.squashY += this.squashVel * dt;
    const invXZ = 1 / Math.sqrt(Math.max(0.45, this.squashY));
    const dashStretch = state === 'dash' ? 1.28 : 1;
    this.rig.scale.set(invXZ, this.squashY, invXZ * dashStretch);

    // Antenna spring lag behind velocity.
    const targetTiltX = THREE.MathUtils.clamp(-vy * 0.03, -0.6, 0.6);
    const speedXZ = Math.hypot(vx, vz);
    const targetTiltZ = THREE.MathUtils.clamp(speedXZ * 0.045, -0.5, 0.5);
    this.antennaVel.x += ((targetTiltX - this.antennaOffset.x) * 90 - this.antennaVel.x * 10) * dt;
    this.antennaVel.y += ((targetTiltZ - this.antennaOffset.y) * 90 - this.antennaVel.y * 10) * dt;
    this.antennaOffset.addScaledVector(this.antennaVel, dt);
    this.antennaPivot.rotation.x = -this.antennaOffset.y;
    this.antennaPivot.rotation.z = this.antennaOffset.x;

    // Procedural limb poses by state.
    const t = this.animTime;
    if (state === 'run' || state === 'slide') {
      this.runPhase += dt * (4 + speedXZ * 1.35);
      const swing = Math.sin(this.runPhase) * (state === 'slide' ? 0.35 : 0.85);
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.9;
      this.rightArm.rotation.x = swing * 0.9;
      this.leftArm.rotation.z = 0.15;
      this.rightArm.rotation.z = -0.15;
      this.torso.position.y = 0.62 + Math.abs(Math.sin(this.runPhase)) * 0.06;
    } else if (state === 'jump') {
      this.leftArm.rotation.set(-2.5, 0, 0.35);
      this.rightArm.rotation.set(-2.5, 0, -0.35);
      this.leftLeg.rotation.x = 0.55;
      this.rightLeg.rotation.x = -0.35;
      this.torso.position.y = 0.64;
    } else if (state === 'fall') {
      const flail = Math.sin(t * 20) * 0.5;
      this.leftArm.rotation.set(-2.2 + flail, 0, 0.65);
      this.rightArm.rotation.set(-2.2 - flail, 0, -0.65);
      this.leftLeg.rotation.x = flail * 0.4;
      this.rightLeg.rotation.x = -flail * 0.4;
      this.torso.position.y = 0.62;
    } else if (state === 'dash') {
      this.leftArm.rotation.set(1.2, 0, 0.2);
      this.rightArm.rotation.set(1.2, 0, -0.2);
      this.leftLeg.rotation.x = 0.9;
      this.rightLeg.rotation.x = 0.9;
    } else {
      // Idle breathing.
      const breath = Math.sin(t * 2.6) * 0.025;
      this.torso.position.y = 0.62 + breath;
      this.head.position.y = 1.18 + breath * 1.2;
      this.leftArm.rotation.set(0, 0, 0.12 + breath);
      this.rightArm.rotation.set(0, 0, -0.12 - breath);
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
    }

    // Eye expression & idle blinking.
    if (this.happyTimer > 0) {
      this.happyTimer = Math.max(0, this.happyTimer - dt);
      this.setExpression('happy');
    } else if (state === 'fall' && vy < -12) {
      this.setExpression('surprised');
    } else {
      this.setExpression('normal');
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) this.blinkTimer = 2.5 + Math.random() * 2.2;
      const blinking = this.blinkTimer < 0.11;
      this.leftEye.scale.y = blinking ? 0.12 : 1;
      this.rightEye.scale.y = blinking ? 0.12 : 1;
    }
  }

  /** Positions and scales the blob shadow on the ground directly beneath VOLT. */
  public updateBlobShadow(x: number, groundY: number, z: number, heightAboveGround: number): void {
    this.blobShadow.position.set(x, groundY + 0.03, z);
    const scale = THREE.MathUtils.clamp(1 - heightAboveGround * 0.06, 0.25, 1);
    this.blobShadow.scale.set(scale, scale, 1);
    const mat = this.blobShadow.material as THREE.MeshBasicMaterial;
    mat.opacity = THREE.MathUtils.clamp(0.5 - heightAboveGround * 0.035, 0.08, 0.5);
  }

  /** Disposes all GPU geometries and materials created for VOLT. */
  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }

  private createEyeGroup(offsetX: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(offsetX, 0.02, 0.29);

    const normal = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.11, 0.13, 0.02)),
      this.eyeMat,
    );
    normal.name = 'normal';

    const happy = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.06, 0.018, 6, 12, Math.PI)),
      this.eyeMat,
    );
    happy.name = 'happy';
    happy.visible = false;

    const surprised = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.035, 0.068, 14)),
      this.eyeMat,
    );
    surprised.name = 'surprised';
    surprised.visible = false;

    const dead = new THREE.Group();
    dead.name = 'dead';
    const barA = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.13, 0.028, 0.02)),
      this.eyeMat,
    );
    barA.rotation.z = Math.PI / 4;
    const barB = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.13, 0.028, 0.02)),
      this.eyeMat,
    );
    barB.rotation.z = -Math.PI / 4;
    dead.add(barA, barB);
    dead.visible = false;

    group.add(normal, happy, surprised, dead);
    return group;
  }

  private setExpression(expr: EyeExpression): void {
    for (const eye of [this.leftEye, this.rightEye]) {
      for (const child of eye.children) {
        child.visible = child.name === expr;
      }
    }
  }

  private startShatter(): void {
    this.shattered = true;
    this.rig.visible = false;
    this.shatterGroup.visible = true;
    for (let i = 0; i < this.shatterCubes.length; i += 1) {
      const entry = this.shatterCubes[i];
      if (!entry) continue;
      entry.mesh.position.set(
        (Math.random() - 0.5) * 0.4,
        0.4 + Math.random() * 0.9,
        (Math.random() - 0.5) * 0.4,
      );
      entry.vel.set((Math.random() - 0.5) * 6, 3 + Math.random() * 5, (Math.random() - 0.5) * 6);
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }
}
