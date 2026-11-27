import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { EventBus, Vec3 } from '../core/EventBus';
import type { QualityPreset } from '../core/Config';
import { hashStringToSeed } from '../core/Random';
import type { PlayerWorldQuery } from '../player/Player';
import { FogController } from './Fog';
import { LevelLoader, type LoadedLevelRuntime } from './LevelLoader';
import type { LevelDefinition } from './LevelTypes';
import { Sky } from './Sky';
import { Skyline } from './Skyline';

const DEFAULT_META = {
  surface: 'metal' as const,
  velocity: [0, 0, 0] as Vec3,
  bounceImpulse: 0,
  isHazard: false,
  onTouched: () => {},
};

/**
 * Owns the active Rapier physics world, instantiated level platforms,
 * height-reactive sky/fog/skyline, and clean resource disposal on level unload.
 */
export class World implements PlayerWorldQuery {
  public physics: RAPIER.World;
  public levelHeightM = 80;
  public checkpointCount = 0;
  public currentLevel: LevelDefinition | null = null;

  private readonly scene: THREE.Scene;
  private readonly bus: EventBus;
  private runtime: LoadedLevelRuntime | null = null;
  private sky: Sky | null = null;
  private fogCtrl: FogController | null = null;
  private skyline: Skyline | null = null;
  private quality: QualityPreset = 'high';

  public constructor(scene: THREE.Scene, bus: EventBus) {
    this.scene = scene;
    this.bus = bus;
    this.physics = new RAPIER.World({ x: 0, y: -28, z: 0 });
  }

  /** Disposes the previous level and builds a fresh scene + physics world. */
  public loadLevel(level: LevelDefinition): void {
    this.disposeCurrentLevel();
    this.physics = new RAPIER.World({ x: 0, y: -28, z: 0 });
    this.currentLevel = level;

    this.runtime = LevelLoader.load(level, this.physics, this.bus);
    this.levelHeightM = this.runtime.totalHeightM;
    this.checkpointCount = this.runtime.checkpoints.filter((c) => !c.isFake).length;
    this.scene.add(this.runtime.group);

    this.sky = new Sky(level.palette);
    this.scene.add(this.sky.mesh);

    this.fogCtrl = new FogController(level.palette);
    this.scene.fog = this.fogCtrl.fog;

    this.skyline = new Skyline(level.palette, hashStringToSeed(level.id), this.levelHeightM);
    this.skyline.setQuality(this.quality);
    this.scene.add(this.skyline.root);

    this.bus.emit('level:loaded', {
      levelId: level.id,
      name: level.name,
      heightM: this.levelHeightM,
      parTimeSec: level.parTimeSec,
    });
  }

  /** Applies the graphics density preset to the active skyline and future levels. */
  public setQuality(quality: QualityPreset): void {
    this.quality = quality;
    this.skyline?.setQuality(quality);
  }

  /** Advances kinematic platforms, dynamic hazards, and Rapier physics step. */
  public fixedUpdate(dt: number, simTime: number, reduceFlashing: boolean): void {
    if (!this.runtime) return;
    for (const rt of this.runtime.runtimes) {
      rt.update(dt, simTime, reduceFlashing);
    }
    this.physics.step();
  }

  /** Updates sky dome, fog density, and distant skyline decor. */
  public renderUpdate(cameraPos: THREE.Vector3, playerY: number, simTime: number): void {
    const ratio = Math.max(0, Math.min(1, playerY / Math.max(40, this.levelHeightM)));
    this.sky?.update(cameraPos, ratio);
    this.fogCtrl?.update(ratio);
    this.skyline?.update(simTime);
  }

  /** Returns surface, velocity, bounce, and hazard info for a contacted Rapier collider. */
  public getPlatformInfo(colliderHandle: number): {
    surface: 'metal' | 'glass' | 'ice';
    velocity: Vec3;
    bounceImpulse: number;
    isHazard: boolean;
    onTouched: () => void;
  } {
    const meta = this.runtime?.colliderMap.get(colliderHandle);
    if (!meta) return DEFAULT_META;
    return {
      surface: meta.surface,
      velocity: meta.getVelocity(),
      bounceImpulse: meta.bounceImpulse,
      isHazard: meta.isHazard,
      onTouched: meta.onTouched,
    };
  }

  /** Sums all active wind zone forces at VOLT's position. */
  public sampleWind(pos: Vec3): Vec3 {
    if (!this.runtime) return [0, 0, 0];
    let fx = 0;
    let fy = 0;
    let fz = 0;
    for (const w of this.runtime.winds) {
      const f = w.sample(pos);
      if (f) {
        fx += f[0];
        fy += f[1];
        fz += f[2];
      }
    }
    return [fx, fy, fz];
  }

  /** Returns strongest wind zone proximity in [0, 1] for directional wind ambience. */
  public getWindProximity(pos: Vec3): { proximity: number; pan: number } {
    if (!this.runtime) return { proximity: 0, pan: 0 };
    let best = 0;
    let pan = 0;
    for (const w of this.runtime.winds) {
      const p = w.proximity(pos);
      if (p > best) {
        best = p;
        pan = Math.max(-1, Math.min(1, (w.pos[0] - pos[0]) / 10));
      }
    }
    return { proximity: best, pan };
  }

  /** Checks DashOrb, FakePlatform, Checkpoint, and Goal triggers at VOLT's position. */
  public checkTriggers(pos: Vec3): {
    collectedOrb: boolean;
    reachedGoal: boolean;
    checkpoint: { pos: Vec3; order: number; fake: boolean } | null;
  } {
    if (!this.runtime) return { collectedOrb: false, reachedGoal: false, checkpoint: null };

    for (const fake of this.runtime.fakes) {
      fake.checkOverlap(pos);
    }

    let collectedOrb = false;
    for (const orb of this.runtime.orbs) {
      if (orb.tryCollect(pos)) collectedOrb = true;
    }

    let checkpoint: { pos: Vec3; order: number; fake: boolean } | null = null;
    for (const chk of this.runtime.checkpoints) {
      if (chk.checkTrigger(pos)) {
        checkpoint = { pos: chk.respawnPos, order: chk.order, fake: chk.isFake };
      }
    }

    let reachedGoal = false;
    for (const gl of this.runtime.goals) {
      if (gl.checkTrigger(pos)) reachedGoal = true;
    }

    return { collectedOrb, reachedGoal, checkpoint };
  }

  /** Checks whether VOLT's capsule intersects any kinematic hazard collider (e.g. rotating bar). */
  public checkHazardIntersection(
    pos: Vec3,
    halfHeight: number,
    radius: number,
    excludeCollider?: RAPIER.Collider | null,
  ): boolean {
    if (!this.runtime) return false;
    let hazardHit = false;
    const shape = new RAPIER.Capsule(halfHeight, radius);
    this.physics.intersectionsWithShape(
      { x: pos[0], y: pos[1] + halfHeight + radius, z: pos[2] },
      { x: 0, y: 0, z: 0, w: 1 },
      shape,
      (col) => {
        if (excludeCollider && col.handle === excludeCollider.handle) return true;
        const meta = this.runtime?.colliderMap.get(col.handle);
        if (meta?.isHazard) {
          hazardHit = true;
          return false;
        }
        return true;
      },
    );
    return hazardHit;
  }

  /** Returns the solid platform collider handle directly beneath VOLT's feet, or -1. */
  public sampleGroundHandleBelow(pos: Vec3, excludeCollider?: RAPIER.Collider | null): number {
    if (!this.runtime) return -1;
    const ray = new RAPIER.Ray({ x: pos[0], y: pos[1] + 0.35, z: pos[2] }, { x: 0, y: -1, z: 0 });
    const hit = this.physics.castRay(
      ray,
      0.75,
      true,
      undefined,
      undefined,
      excludeCollider ?? undefined,
    );
    if (!hit) return -1;
    const meta = this.runtime.colliderMap.get(hit.collider.handle);
    return meta && !meta.isHazard ? hit.collider.handle : -1;
  }

  /** Casts a vertical Rapier ray downward to project VOLT's soft blob shadow. */
  public sampleGroundBelow(pos: Vec3, excludeCollider?: RAPIER.Collider | null): number {
    const ray = new RAPIER.Ray({ x: pos[0], y: pos[1] + 0.2, z: pos[2] }, { x: 0, y: -1, z: 0 });
    const hit = this.physics.castRay(
      ray,
      25,
      true,
      undefined,
      undefined,
      excludeCollider ?? undefined,
    );
    if (!hit) return pos[1] - 25;
    return pos[1] + 0.2 - hit.timeOfImpact;
  }

  /** Casts a camera pullback ray from target toward desired camera position. */
  public raycastObstruction(
    origin: Vec3,
    dir: Vec3,
    maxDist: number,
    excludeCollider?: RAPIER.Collider | null,
  ): number | null {
    const ray = new RAPIER.Ray(
      { x: origin[0], y: origin[1], z: origin[2] },
      { x: dir[0], y: dir[1], z: dir[2] },
    );
    const hit = this.physics.castRay(
      ray,
      maxDist,
      true,
      undefined,
      undefined,
      excludeCollider ?? undefined,
    );
    return hit ? hit.timeOfImpact : null;
  }

  /** Releases all Three.js geometries, materials, and Rapier WASM memory. */
  public disposeCurrentLevel(): void {
    if (this.runtime) {
      this.scene.remove(this.runtime.group);
      this.runtime.staticBatch.dispose();
      for (const rt of this.runtime.runtimes) rt.dispose();
      this.runtime = null;
    }
    if (this.sky) {
      this.scene.remove(this.sky.mesh);
      this.sky.dispose();
      this.sky = null;
    }
    if (this.skyline) {
      this.scene.remove(this.skyline.root);
      this.skyline.dispose();
      this.skyline = null;
    }
    this.physics.free();
  }
}
