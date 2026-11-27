import { CONFIG, type GameConfig } from '../core/Config';
import type { Vec3 } from '../core/EventBus';
import { computeJumpCapabilities } from '../player/PlayerController';
import type { LevelDefinition, PlatformDef } from './LevelTypes';

/** Validation result returned by validateLevel(). */
export interface LevelValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly totalHeightM: number;
}

interface StandableBox {
  readonly index: number;
  readonly kind: PlatformDef['kind'];
  readonly center: Vec3;
  readonly half: Vec3;
  readonly bounceImpulse: number;
  readonly fakeCheckpoint: boolean;
  readonly movingTo?: Vec3;
}

/** Extracts standable solid bounds (excluding fake platforms and hazard bars). */
function extractStandableBoxes(platforms: readonly PlatformDef[]): StandableBox[] {
  const result: StandableBox[] = [];
  for (let i = 0; i < platforms.length; i += 1) {
    const p = platforms[i];
    if (!p || p.kind === 'fake' || p.kind === 'rotatingBar') continue;
    if (p.kind === 'moving') {
      result.push({
        index: i,
        kind: p.kind,
        center: p.from,
        half: [p.size[0] / 2, p.size[1] / 2, p.size[2] / 2],
        bounceImpulse: 0,
        fakeCheckpoint: false,
        movingTo: p.to,
      });
    } else {
      result.push({
        index: i,
        kind: p.kind,
        center: p.pos,
        half: [p.size[0] / 2, p.size[1] / 2, p.size[2] / 2],
        bounceImpulse: p.kind === 'bounce' ? (p.impulse ?? CONFIG.player.bounceDefaultImpulse) : 0,
        fakeCheckpoint: p.kind === 'checkpoint' && Boolean(p.fake),
      });
    }
  }
  return result;
}

/** Computes minimum horizontal edge-to-edge distance between two standable platforms. */
function minHorizontalGap(a: StandableBox, b: StandableBox): number {
  const aCenters: Vec3[] = a.movingTo
    ? [
        a.center,
        a.movingTo,
        [
          (a.center[0] + a.movingTo[0]) / 2,
          (a.center[1] + a.movingTo[1]) / 2,
          (a.center[2] + a.movingTo[2]) / 2,
        ],
      ]
    : [a.center];
  const bCenters: Vec3[] = b.movingTo
    ? [
        b.center,
        b.movingTo,
        [
          (b.center[0] + b.movingTo[0]) / 2,
          (b.center[1] + b.movingTo[1]) / 2,
          (b.center[2] + b.movingTo[2]) / 2,
        ],
      ]
    : [b.center];

  let best = Number.POSITIVE_INFINITY;
  for (const ac of aCenters) {
    for (const bc of bCenters) {
      const dx = Math.max(0, Math.abs(ac[0] - bc[0]) - a.half[0] - b.half[0]);
      const dz = Math.max(0, Math.abs(ac[2] - bc[2]) - a.half[2] - b.half[2]);
      best = Math.min(best, Math.hypot(dx, dz));
    }
  }
  return best;
}

/** Computes minimum vertical rise from top of `a` to top of `b`. */
function minVerticalRise(a: StandableBox, b: StandableBox): number {
  const aTopMax = Math.max(a.center[1], a.movingTo ? a.movingTo[1] : a.center[1]) + a.half[1];
  const bTopMin = Math.min(b.center[1], b.movingTo ? b.movingTo[1] : b.center[1]) + b.half[1];
  return bTopMin - aTopMax;
}

/** Counts dash orbs positioned between two platforms to extend horizontal reach. */
function countOrbsBetween(
  a: StandableBox,
  b: StandableBox,
  orbs: LevelDefinition['dashOrbs'],
): number {
  const minX = Math.min(a.center[0], b.center[0]) - 6;
  const maxX = Math.max(a.center[0], b.center[0]) + 6;
  const minY = Math.min(a.center[1], b.center[1]) - 3;
  const maxY = Math.max(a.center[1], b.center[1]) + 6;
  const minZ = Math.min(a.center[2], b.center[2]) - 6;
  const maxZ = Math.max(a.center[2], b.center[2]) + 6;
  let count = 0;
  for (const o of orbs) {
    const [x, y, z] = o.pos;
    if (x >= minX && x <= maxX && y >= minY && y <= maxY && z >= minZ && z <= maxZ) {
      count += 1;
    }
  }
  return count;
}

/**
 * Pure level schema and reachability validator.
 * Uses Config physics formulas to guarantee spawn solidity, checkpoint reachability,
 * and clearable gaps between consecutive main-path platforms.
 */
export function validateLevel(
  level: LevelDefinition,
  cfg: GameConfig = CONFIG,
): LevelValidationResult {
  const errors: string[] = [];

  if (!level.id.trim()) errors.push('Level id is required.');
  if (!level.name.trim()) errors.push('Level name is required.');
  if (level.parTimeSec <= 0) errors.push('Level parTimeSec must be positive.');
  if (level.platforms.length === 0) errors.push('Level must define at least one platform.');

  const boxes = extractStandableBoxes(level.platforms);
  const goalBox = boxes.find((b) => b.kind === 'goal');
  if (!goalBox) errors.push(`Level "${level.id}" is missing a goal platform.`);

  // Verify spawn sits directly above a solid platform.
  const [sx, sy, sz] = level.spawn;
  const spawnPlatform = boxes.find((b) => {
    const topY = b.center[1] + b.half[1];
    return (
      Math.abs(sx - b.center[0]) <= b.half[0] + 0.25 &&
      Math.abs(sz - b.center[2]) <= b.half[2] + 0.25 &&
      sy >= topY - 0.1 &&
      sy <= topY + 3.0
    );
  });
  if (!spawnPlatform) {
    errors.push(`Level "${level.id}" spawn [${sx}, ${sy}, ${sz}] is not above a solid platform.`);
  }

  const caps = computeJumpCapabilities(cfg);
  const g = cfg.player.gravity;

  // Check consecutive solid platforms along the authored ascent path.
  for (let i = 0; i < boxes.length - 1; i += 1) {
    const curr = boxes[i];
    const next = boxes[i + 1];
    if (!curr || !next) continue;
    if (next.fakeCheckpoint) continue;

    const rise = minVerticalRise(curr, next);
    const gap = minHorizontalGap(curr, next);

    const launchVy = curr.bounceImpulse > 0 ? curr.bounceImpulse : cfg.player.jumpSpeed;
    const maxRise = (launchVy * launchVy) / (2 * g) + 0.35; // includes autostep/capsule margin
    if (rise > maxRise) {
      errors.push(
        `Level "${level.id}" step ${curr.index}->${next.index}: vertical rise ${rise.toFixed(2)}m exceeds max ${maxRise.toFixed(2)}m.`,
      );
      continue;
    }

    // Solve air time available to reach target height `rise`.
    const disc = Math.max(0, launchVy * launchVy - 2 * g * Math.max(-12, rise));
    const airTime = (launchVy + Math.sqrt(disc)) / g;
    const orbsBetween = countOrbsBetween(curr, next, level.dashOrbs);
    const extraDash = (1 + orbsBetween) * caps.dashDist;
    const maxReach = cfg.player.runSpeed * airTime + extraDash + 0.8;

    if (gap > maxReach) {
      errors.push(
        `Level "${level.id}" step ${curr.index}->${next.index}: horizontal gap ${gap.toFixed(2)}m exceeds max reach ${maxReach.toFixed(2)}m.`,
      );
    }
  }

  const maxTopY = boxes.reduce((acc, b) => Math.max(acc, b.center[1] + b.half[1]), 0);
  return {
    valid: errors.length === 0,
    errors,
    totalHeightM: Math.round(maxTopY),
  };
}
