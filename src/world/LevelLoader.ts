import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { CONFIG } from '../core/Config';
import type { EventBus } from '../core/EventBus';
import type { LevelDefinition } from './LevelTypes';
import { validateLevel } from './LevelValidator';
import { BouncePad } from './platforms/BouncePad';
import { CheckpointPlatform } from './platforms/Checkpoint';
import { CrumblePlatform } from './platforms/CrumblePlatform';
import { DashOrb } from './platforms/DashOrb';
import { FakePlatform } from './platforms/FakePlatform';
import { IcePlatform } from './platforms/IcePlatform';
import { MovingPlatform } from './platforms/MovingPlatform';
import { RotatingBar } from './platforms/RotatingBar';
import { StaticPlatformBatch, type StaticPlatformEntry } from './platforms/StaticPlatform';
import type { ColliderMetadata, PlatformRuntime } from './platforms/types';
import { WindZone } from './platforms/WindZone';

/** Instantiated runtime objects produced by LevelLoader.load(). */
export interface LoadedLevelRuntime {
  readonly group: THREE.Group;
  readonly staticBatch: StaticPlatformBatch;
  readonly runtimes: PlatformRuntime[];
  readonly fakes: FakePlatform[];
  readonly winds: WindZone[];
  readonly orbs: DashOrb[];
  readonly checkpoints: CheckpointPlatform[];
  readonly goals: CheckpointPlatform[];
  readonly colliderMap: Map<number, ColliderMetadata>;
  readonly totalHeightM: number;
}

/**
 * Validates level data via LevelValidator and instantiates all Three.js
 * meshes (with InstancedMesh batching for static platforms) and Rapier colliders.
 */
export class LevelLoader {
  /** Instantiates a validated LevelDefinition into a Three.js Group + Rapier World. */
  public static load(
    level: LevelDefinition,
    physics: RAPIER.World,
    bus: EventBus,
  ): LoadedLevelRuntime {
    const validation = validateLevel(level, CONFIG);
    if (!validation.valid) {
      console.warn(`Level validation warnings for ${level.id}:`, validation.errors);
    }

    const group = new THREE.Group();
    const colliderMap = new Map<number, ColliderMetadata>();
    const register = (handle: number, meta: ColliderMetadata): void => {
      colliderMap.set(handle, meta);
    };

    const staticEntries: StaticPlatformEntry[] = [];
    const runtimes: PlatformRuntime[] = [];
    const fakes: FakePlatform[] = [];
    const winds: WindZone[] = [];
    const orbs: DashOrb[] = [];
    const checkpoints: CheckpointPlatform[] = [];
    const goals: CheckpointPlatform[] = [];

    for (const def of level.platforms) {
      switch (def.kind) {
        case 'static':
          staticEntries.push({
            pos: def.pos,
            size: def.size,
            surface: def.surface ?? 'metal',
          });
          break;
        case 'moving': {
          const mp = new MovingPlatform(
            def.from,
            def.to,
            def.size,
            def.speed,
            def.phase ?? 0,
            level.palette.accent,
            physics,
            register,
          );
          runtimes.push(mp);
          group.add(mp.mesh);
          break;
        }
        case 'crumble': {
          const cp = new CrumblePlatform(
            def.pos,
            def.size,
            def.delaySec ?? 0.65,
            def.respawnSec ?? 3.2,
            physics,
            bus,
            register,
          );
          runtimes.push(cp);
          group.add(cp.mesh);
          break;
        }
        case 'ice': {
          const ip = new IcePlatform(def.pos, def.size, physics, register);
          runtimes.push(ip);
          group.add(ip.mesh);
          break;
        }
        case 'bounce': {
          const bp = new BouncePad(
            def.pos,
            def.size,
            def.impulse ?? CONFIG.player.bounceDefaultImpulse,
            physics,
            register,
          );
          runtimes.push(bp);
          group.add(bp.mesh);
          break;
        }
        case 'fake': {
          const fp = new FakePlatform(def.pos, def.size, level.palette.primary, bus);
          runtimes.push(fp);
          fakes.push(fp);
          group.add(fp.mesh);
          break;
        }
        case 'rotatingBar': {
          const rb = new RotatingBar(
            def.pos,
            def.length,
            def.radius,
            def.speedRad,
            physics,
            register,
          );
          runtimes.push(rb);
          group.add(rb.mesh);
          break;
        }
        case 'checkpoint': {
          const chk = new CheckpointPlatform(
            def.pos,
            def.size,
            def.order,
            Boolean(def.fake),
            false,
            physics,
            register,
          );
          runtimes.push(chk);
          checkpoints.push(chk);
          group.add(chk.mesh);
          break;
        }
        case 'goal': {
          const gl = new CheckpointPlatform(def.pos, def.size, 999, false, true, physics, register);
          runtimes.push(gl);
          goals.push(gl);
          group.add(gl.mesh);
          break;
        }
      }
    }

    const staticBatch = new StaticPlatformBatch(staticEntries, level.palette, physics, register);
    group.add(staticBatch.root);

    for (const wz of level.windZones) {
      const zone = new WindZone(wz.pos, wz.size, wz.force);
      runtimes.push(zone);
      winds.push(zone);
      group.add(zone.mesh);
    }

    for (const orbDef of level.dashOrbs) {
      const orb = new DashOrb(orbDef.pos, orbDef.respawnSec ?? 2.8);
      runtimes.push(orb);
      orbs.push(orb);
      group.add(orb.mesh);
    }

    return {
      group,
      staticBatch,
      runtimes,
      fakes,
      winds,
      orbs,
      checkpoints,
      goals,
      colliderMap,
      totalHeightM: Math.max(40, validation.totalHeightM),
    };
  }
}
