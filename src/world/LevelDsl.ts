import type { SurfaceKind } from '../core/Config';
import type { Vec3 } from '../core/EventBus';
import type { DashOrbDef, PlatformDef, WindZoneDef } from './LevelTypes';

const DEFAULT_THICKNESS = 0.7;

/** Creates a static neon platform centered at (x, y, z) with width w and depth d. */
export function platform(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  surface: Exclude<SurfaceKind, 'ice'> = 'metal',
  h: number = DEFAULT_THICKNESS,
): PlatformDef {
  return { kind: 'static', pos: [x, y, z], size: [w, h, d], surface };
}

/** Creates a kinematic oscillating moving platform. */
export function moving(opts: {
  from: Vec3;
  to: Vec3;
  size?: Vec3;
  speed: number;
  phase?: number;
}): PlatformDef {
  return {
    kind: 'moving',
    from: opts.from,
    to: opts.to,
    size: opts.size ?? [3.6, DEFAULT_THICKNESS, 3.6],
    speed: opts.speed,
    phase: opts.phase ?? 0,
  };
}

/** Creates a crumbling platform that shakes and breaks shortly after landing. */
export function crumble(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  delaySec = 0.65,
  respawnSec = 3.2,
): PlatformDef {
  return {
    kind: 'crumble',
    pos: [x, y, z],
    size: [w, DEFAULT_THICKNESS, d],
    delaySec,
    respawnSec,
  };
}

/** Creates a low-friction ice platform. */
export function ice(x: number, y: number, z: number, w: number, d: number): PlatformDef {
  return { kind: 'ice', pos: [x, y, z], size: [w, DEFAULT_THICKNESS, d] };
}

/** Creates a high-impulse bounce pad. */
export function bounce(
  x: number,
  y: number,
  z: number,
  w = 3.2,
  d = 3.2,
  impulse = 20.5,
): PlatformDef {
  return { kind: 'bounce', pos: [x, y, z], size: [w, 0.55, d], impulse };
}

/** Creates a rage-bait fake platform with a subtle visual flicker tell. */
export function fake(x: number, y: number, z: number, w: number, d: number): PlatformDef {
  return { kind: 'fake', pos: [x, y, z], size: [w, DEFAULT_THICKNESS, d] };
}

/** Creates a spinning neon hazard bar. */
export function rotatingBar(
  x: number,
  y: number,
  z: number,
  length: number,
  speedRad = 1.6,
  radius = 0.24,
): PlatformDef {
  return { kind: 'rotatingBar', pos: [x, y, z], length, radius, speedRad };
}

/** Creates a checkpoint platform (or a fake rage-bait checkpoint if fake = true). */
export function checkpoint(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  order: number,
  isFake = false,
): PlatformDef {
  return {
    kind: 'checkpoint',
    pos: [x, y, z],
    size: [w, DEFAULT_THICKNESS, d],
    order,
    fake: isFake,
  };
}

/** Creates the summit goal platform that finishes the level. */
export function goal(x: number, y: number, z: number, w = 5.5, d = 5.5): PlatformDef {
  return { kind: 'goal', pos: [x, y, z], size: [w, 0.9, d] };
}

/** Creates a lateral wind zone volume. */
export function wind(pos: Vec3, size: Vec3, force: Vec3): WindZoneDef {
  return { pos, size, force };
}

/** Creates a floating mid-air dash recharge orb. */
export function dashOrb(x: number, y: number, z: number, respawnSec = 2.8): DashOrbDef {
  return { pos: [x, y, z], respawnSec };
}
