import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/core/Config';
import { EventBus } from '../../src/core/EventBus';
import { MovingPlatform } from '../../src/world/platforms/MovingPlatform';
import type { ColliderMetadata } from '../../src/world/platforms/types';
import { World } from '../../src/world/World';

describe('World & Platform physics bug-fix invariants', () => {
  it('initializes MovingPlatform at its phase position without a frame-1 velocity spike', async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -28, z: 0 });
    let meta: ColliderMetadata | null = null;
    const mp = new MovingPlatform(
      [0, 0, 0],
      [10, 0, 0],
      [3.5, 0.7, 3.5],
      1.5,
      Math.PI,
      '#00f0ff',
      world,
      (_handle, m) => {
        meta = m;
      },
    );

    // At simTime = 0 with phase = PI, t = 0.5 - 0.5 * cos(PI) = 1.0 -> starts at `to` (x = 10)
    expect(mp.mesh.position.x).toBeCloseTo(10, 4);
    mp.update(1 / 60, 0);
    expect(meta).not.toBeNull();
    expect(Math.hypot(...meta!.getVelocity())).toBeLessThan(0.01);

    mp.dispose();
    world.free();
  });

  it('detects RotatingBar hazard intersection even when player is stationary', async () => {
    await RAPIER.init();
    const scene = new THREE.Scene();
    const bus = new EventBus();
    const world = new World(scene, bus);

    world.loadLevel({
      id: 'hazard-test',
      index: 99,
      name: 'Hazard Test',
      subtitle: 'Test',
      parTimeSec: 30,
      spawn: [0, 1.4, 0],
      palette: {
        skyBottom: '#000000',
        skyTop: '#000000',
        fogColor: '#000000',
        primary: '#00f0ff',
        accent: '#ff2bd6',
        platformBase: '#111111',
      },
      music: { bpm: 120, rootMidi: 45, scale: 'minor' },
      platforms: [
        { kind: 'static', pos: [0, 0, 0], size: [6, 0.7, 6] },
        { kind: 'rotatingBar', pos: [0, 1.15, 0], length: 4.6, radius: 0.24, speedRad: 1.5 },
        { kind: 'goal', pos: [0, 2, -3], size: [4, 0.9, 4] },
      ],
      windZones: [],
      dashOrbs: [],
    });

    world.fixedUpdate(1 / 60, 0, false);

    // Player standing at [1.5, 0.35, 0] right inside the bar's sweep
    const hit = world.checkHazardIntersection(
      [1.5, 0.35, 0],
      CONFIG.player.capsuleHalfHeight,
      CONFIG.player.capsuleRadius,
    );
    expect(hit).toBe(true);

    // Player standing safely away at [0, 0.35, 2.2]
    const safe = world.checkHazardIntersection(
      [0, 0.35, 2.2],
      CONFIG.player.capsuleHalfHeight,
      CONFIG.player.capsuleRadius,
    );
    expect(safe).toBe(false);

    world.disposeCurrentLevel();
  });
});
