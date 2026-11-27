import { CONFIG, type GameConfig, type SurfaceKind } from '../core/Config';
import type { Vec3 } from '../core/EventBus';

/** Inputs required by PlayerController.step() without any DOM or Three.js types. */
export interface MovementInput {
  moveX: number;
  moveZ: number;
  cameraYaw: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
}

/** External environmental state sampled from Rapier and platform queries. */
export interface EnvironmentSample {
  grounded: boolean;
  surface: SurfaceKind;
  platformVelocity: Vec3;
  windForce: Vec3;
  bounceImpulse: number;
  headBonked: boolean;
}

/** Mutable physics state owned by PlayerController. */
export interface MovementState {
  vx: number;
  vy: number;
  vz: number;
  facingYaw: number;
  grounded: boolean;
  wasGrounded: boolean;
  surface: SurfaceKind;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashAvailable: boolean;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirZ: number;
  consecutiveAirJumps: number;
  peakY: number;
  fallStartY: number;
  landTimer: number;
  dead: boolean;
  deadTimer: number;
}

/** Output of a single pure movement step. */
export interface MovementStepResult {
  desiredDelta: [number, number, number];
  jumped: boolean;
  dashed: boolean;
  bounced: boolean;
  landed: boolean;
  impactSpeed: number;
  fallDistance: number;
  horizontalSpeed: number;
}

/** Computes VOLT's theoretical max jump height and horizontal reach from Config. */
export function computeJumpCapabilities(cfg: GameConfig = CONFIG): {
  maxJumpHeight: number;
  airTimeSec: number;
  maxJumpDist: number;
  dashDist: number;
  maxJumpWithDashDist: number;
} {
  const { jumpSpeed, gravity, runSpeed, dashSpeed, dashDurationSec } = cfg.player;
  const maxJumpHeight = (jumpSpeed * jumpSpeed) / (2 * gravity);
  const airTimeSec = (2 * jumpSpeed) / gravity;
  const maxJumpDist = runSpeed * airTimeSec;
  const dashDist = dashSpeed * dashDurationSec;
  return {
    maxJumpHeight,
    airTimeSec,
    maxJumpDist,
    dashDist,
    maxJumpWithDashDist: maxJumpDist + dashDist,
  };
}

/**
 * Pure, deterministic movement controller for VOLT.
 * Handles variable jump height, coyote time, jump buffering, acceleration curves,
 * ice sliding, moving platform carry, bounce pads, wind zones, and air dash.
 */
export class PlayerController {
  public readonly state: MovementState;
  private readonly cfg: GameConfig;

  public constructor(cfg: GameConfig = CONFIG) {
    this.cfg = cfg;
    this.state = this.createInitialState(0);
  }

  /** Resets movement state at a given vertical height (spawn or checkpoint). */
  public reset(y: number): void {
    Object.assign(this.state, this.createInitialState(y));
  }

  /** Recharges air dash (called when touching a DashOrb or landing). */
  public rechargeDash(): void {
    this.state.dashAvailable = true;
  }

  /** Kills VOLT (void fall or hazard) and starts shatter timer. */
  public triggerDeath(): void {
    this.state.dead = true;
    this.state.deadTimer = 0.75;
    this.state.vx = 0;
    this.state.vy = 0;
    this.state.vz = 0;
  }

  /**
   * Advances movement physics by one fixed timestep `dt`.
   * Returns the desired world-space translation to pass into Rapier's character controller.
   */
  public step(
    dt: number,
    currentY: number,
    input: MovementInput,
    env: EnvironmentSample,
  ): MovementStepResult {
    const s = this.state;
    const p = this.cfg.player;

    if (s.dead) {
      s.deadTimer = Math.max(0, s.deadTimer - dt);
      return {
        desiredDelta: [0, 0, 0],
        jumped: false,
        dashed: false,
        bounced: false,
        landed: false,
        impactSpeed: 0,
        fallDistance: 0,
        horizontalSpeed: 0,
      };
    }

    const prevVy = s.vy;
    const landed = !s.wasGrounded && env.grounded;
    let impactSpeed = 0;
    let fallDistance = 0;

    if (landed) {
      impactSpeed = Math.max(0, -prevVy);
      fallDistance = Math.max(0, s.fallStartY - currentY);
      s.dashAvailable = true;
      s.consecutiveAirJumps = 0;
      s.landTimer = impactSpeed >= p.hardLandSpeed ? 0.16 : 0.08;
      s.vy = Math.min(0, s.vy);
    } else if (s.wasGrounded && !env.grounded) {
      s.fallStartY = currentY;
    }

    s.grounded = env.grounded;
    s.surface = env.surface;
    s.wasGrounded = env.grounded;
    if (s.landTimer > 0) s.landTimer = Math.max(0, s.landTimer - dt);
    if (s.dashCooldown > 0) s.dashCooldown = Math.max(0, s.dashCooldown - dt);

    if (env.grounded) {
      s.coyoteTimer = p.coyoteTimeSec;
      s.fallStartY = currentY;
      s.peakY = Math.max(s.peakY, currentY);
    } else {
      s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);
      if (currentY > s.fallStartY) s.fallStartY = currentY;
    }

    if (input.jumpPressed) {
      s.jumpBufferTimer = p.jumpBufferSec;
    } else {
      s.jumpBufferTimer = Math.max(0, s.jumpBufferTimer - dt);
    }

    // Transform local WASD input into camera-relative world XZ direction.
    const sinY = Math.sin(input.cameraYaw);
    const cosY = Math.cos(input.cameraYaw);
    const wishX = input.moveX * cosY + input.moveZ * sinY;
    const wishZ = -input.moveX * sinY + input.moveZ * cosY;
    const wishMag = Math.hypot(wishX, wishZ);
    const dirX = wishMag > 0.001 ? wishX / wishMag : 0;
    const dirZ = wishMag > 0.001 ? wishZ / wishMag : 0;

    if (wishMag > 0.05) {
      s.facingYaw = Math.atan2(dirX, dirZ);
    }

    let dashed = false;
    if (
      input.dashPressed &&
      !env.grounded &&
      s.dashAvailable &&
      s.dashCooldown <= 0 &&
      s.dashTimer <= 0
    ) {
      dashed = true;
      s.dashAvailable = false;
      s.dashTimer = p.dashDurationSec;
      s.dashCooldown = p.dashCooldownSec;
      s.dashDirX = wishMag > 0.05 ? dirX : Math.sin(s.facingYaw);
      s.dashDirZ = wishMag > 0.05 ? dirZ : Math.cos(s.facingYaw);
      s.vx = s.dashDirX * p.dashSpeed;
      s.vz = s.dashDirZ * p.dashSpeed;
      s.vy = 0;
    }

    let jumped = false;
    let bounced = false;

    if (env.bounceImpulse > 0) {
      bounced = true;
      s.vy = env.bounceImpulse;
      s.coyoteTimer = 0;
      s.jumpBufferTimer = 0;
      s.dashTimer = 0;
      s.dashAvailable = true;
      s.fallStartY = currentY;
    } else if (s.jumpBufferTimer > 0 && s.coyoteTimer > 0) {
      jumped = true;
      // Inherit moving platform velocity on takeoff for natural momentum.
      s.vx += env.platformVelocity[0];
      s.vz += env.platformVelocity[2];
      s.vy = p.jumpSpeed + Math.max(0, env.platformVelocity[1]);
      s.coyoteTimer = 0;
      s.jumpBufferTimer = 0;
      s.dashTimer = 0;
      s.consecutiveAirJumps += 1;
    }

    if (s.dashTimer > 0) {
      s.dashTimer = Math.max(0, s.dashTimer - dt);
      s.vx = s.dashDirX * p.dashSpeed;
      s.vz = s.dashDirZ * p.dashSpeed;
      s.vy = 0;
    } else {
      const targetVx = dirX * p.runSpeed * Math.min(1, wishMag);
      const targetVz = dirZ * p.runSpeed * Math.min(1, wishMag);
      const accel = this.pickAccel(
        env.grounded && !jumped && !bounced,
        env.surface,
        wishMag > 0.05,
      );

      s.vx = moveToward(s.vx, targetVx, accel * dt);
      s.vz = moveToward(s.vz, targetVz, accel * dt);

      // Apply wind zone lateral force.
      s.vx += env.windForce[0] * dt;
      s.vz += env.windForce[2] * dt;

      // Variable jump height: releasing Space early cuts upward velocity.
      if (!input.jumpHeld && s.vy > 0 && !bounced) {
        s.vy *= Math.pow(p.jumpCutMultiplier, dt * 12);
      }

      if (env.headBonked && s.vy > 0) {
        s.vy = 0;
      }

      if (env.grounded && !jumped && !bounced) {
        // Keep slight downward bias so Rapier snap-to-ground stays solid on slopes.
        s.vy = -1.5;
      } else {
        s.vy = Math.max(-p.maxFallSpeed, s.vy - p.gravity * dt);
      }
    }

    const carryX = env.grounded ? env.platformVelocity[0] : 0;
    const carryY = env.grounded && !jumped && !bounced ? env.platformVelocity[1] : 0;
    const carryZ = env.grounded ? env.platformVelocity[2] : 0;

    return {
      desiredDelta: [(s.vx + carryX) * dt, (s.vy + carryY) * dt, (s.vz + carryZ) * dt],
      jumped,
      dashed,
      bounced,
      landed,
      impactSpeed,
      fallDistance,
      horizontalSpeed: Math.hypot(s.vx, s.vz),
    };
  }

  private pickAccel(grounded: boolean, surface: SurfaceKind, hasInput: boolean): number {
    const p = this.cfg.player;
    if (!grounded) return hasInput ? p.airAccel : p.airDecel;
    if (surface === 'ice') return hasInput ? p.iceAccel : p.iceDecel;
    return hasInput ? p.groundAccel : p.groundDecel;
  }

  private createInitialState(y: number): MovementState {
    return {
      vx: 0,
      vy: 0,
      vz: 0,
      facingYaw: Math.PI,
      grounded: false,
      wasGrounded: false,
      surface: 'metal',
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      dashAvailable: true,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 0,
      dashDirZ: -1,
      consecutiveAirJumps: 0,
      peakY: y,
      fallStartY: y,
      landTimer: 0,
      dead: false,
      deadTimer: 0,
    };
  }
}

function moveToward(current: number, target: number, maxDelta: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= maxDelta) return target;
  return current + Math.sign(diff) * maxDelta;
}
