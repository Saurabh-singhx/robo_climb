import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { CONFIG } from '../core/Config';
import type { EventBus, PlayerStateName, Vec3 } from '../core/EventBus';
import type { InputSnapshot } from '../core/Input';
import { StateMachine } from '../core/StateMachine';
import { PlayerController } from './PlayerController';
import { ALL_PLAYER_STATES, type PlayerStateContext } from './PlayerStates';
import { PlayerView } from './PlayerView';

/** Minimal world query contract required by Player to avoid circular imports. */
export interface PlayerWorldQuery {
  readonly physics: RAPIER.World;
  readonly levelHeightM: number;
  getPlatformInfo(colliderHandle: number): {
    surface: 'metal' | 'glass' | 'ice';
    velocity: Vec3;
    bounceImpulse: number;
    isHazard: boolean;
    onTouched: () => void;
  };
  sampleWind(pos: Vec3): Vec3;
  checkTriggers(pos: Vec3): {
    collectedOrb: boolean;
    reachedGoal: boolean;
    checkpoint: { pos: Vec3; order: number; fake: boolean } | null;
  };
  checkHazardIntersection(
    pos: Vec3,
    halfHeight: number,
    radius: number,
    excludeCollider?: RAPIER.Collider | null,
  ): boolean;
  sampleGroundHandleBelow(pos: Vec3, excludeCollider?: RAPIER.Collider | null): number;
  sampleGroundBelow(pos: Vec3, excludeCollider?: RAPIER.Collider | null): number;
}

/**
 * Owns VOLT's Rapier KinematicCharacterController, pure PlayerController,
 * character StateMachine, and procedural PlayerView with render interpolation.
 */
export class Player {
  public readonly controller = new PlayerController(CONFIG);
  public readonly view = new PlayerView(false);
  public readonly fsm: StateMachine<PlayerStateName, PlayerStateContext>;

  private readonly bus: EventBus;
  private readonly prevPos = new THREE.Vector3();
  private readonly currPos = new THREE.Vector3();
  private readonly interpPos = new THREE.Vector3();

  private charController: RAPIER.KinematicCharacterController | null = null;
  private body: RAPIER.RigidBody | null = null;
  private collider: RAPIER.Collider | null = null;

  private respawnPos: Vec3 = [0, 2, 0];
  private stepAccum = 0;
  private leftFootNext = true;
  private highestReachedY = 0;
  private highestCheckpointOrder = 0;
  private lastTouchedHandle = -1;
  private headBonked = false;

  public constructor(bus: EventBus) {
    this.bus = bus;
    this.fsm = new StateMachine<PlayerStateName, PlayerStateContext>(
      'idle',
      ALL_PLAYER_STATES,
      (from, to) => {
        this.bus.emit('player:stateChanged', { from, to });
      },
    );
  }

  /** Attaches VOLT's kinematic capsule to a freshly created Rapier world. */
  public attachToWorld(physics: RAPIER.World, spawn: Vec3): void {
    this.detachFromWorld();
    const p = CONFIG.player;
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      spawn[0],
      spawn[1] + p.capsuleHalfHeight + p.capsuleRadius,
      spawn[2],
    );
    this.body = physics.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.capsule(p.capsuleHalfHeight, p.capsuleRadius);
    this.collider = physics.createCollider(colDesc, this.body);

    const kcc = physics.createCharacterController(0.02);
    kcc.setMaxSlopeClimbAngle((p.slopeLimitDeg * Math.PI) / 180);
    kcc.setMinSlopeSlideAngle(((p.slopeLimitDeg + 8) * Math.PI) / 180);
    kcc.enableAutostep(p.autostepHeight, 0.25, true);
    kcc.enableSnapToGround(p.snapToGroundDist);
    kcc.setApplyImpulsesToDynamicBodies(false);
    this.charController = kcc;

    this.respawnPos = spawn;
    this.highestReachedY = spawn[1];
    this.highestCheckpointOrder = 0;
    this.lastTouchedHandle = -1;
    this.headBonked = false;
    this.teleport(spawn);
    this.fsm.start({
      movement: this.controller.state,
      horizontalSpeed: 0,
      inputActive: false,
    });
  }

  /** Detaches references before the Rapier world is freed. */
  public detachFromWorld(): void {
    this.charController = null;
    this.body = null;
    this.collider = null;
  }

  /** Updates active checkpoint respawn position. */
  public setRespawn(pos: Vec3): void {
    this.respawnPos = pos;
  }

  /** Teleports VOLT to a world position and resets velocity. */
  public teleport(pos: Vec3): void {
    const p = CONFIG.player;
    const centerY = pos[1] + p.capsuleHalfHeight + p.capsuleRadius;
    this.lastTouchedHandle = -1;
    this.headBonked = false;
    this.body?.setNextKinematicTranslation({ x: pos[0], y: centerY, z: pos[2] });
    this.body?.setTranslation({ x: pos[0], y: centerY, z: pos[2] }, true);
    this.prevPos.set(pos[0], pos[1], pos[2]);
    this.currPos.set(pos[0], pos[1], pos[2]);
    this.interpPos.copy(this.currPos);
    this.controller.reset(pos[1]);
    this.view.root.position.copy(this.currPos);
  }

  /** Returns VOLT's active Rapier capsule collider for raycast exclusions. */
  public getCollider(): RAPIER.Collider | null {
    return this.collider;
  }

  /** Returns the highest real checkpoint order reached in the current run. */
  public getHighestCheckpointOrder(): number {
    return this.highestCheckpointOrder;
  }

  /** Advances fixed-timestep physics and emits gameplay events via EventBus. */
  public fixedUpdate(
    dt: number,
    input: InputSnapshot,
    cameraYaw: number,
    world: PlayerWorldQuery,
  ): void {
    if (!this.body || !this.collider || !this.charController) return;

    if (input.respawnPressed && !this.controller.state.dead) {
      this.kill('respawn');
      return;
    }

    if (this.controller.state.dead) {
      this.controller.step(
        dt,
        this.currPos.y,
        {
          moveX: 0,
          moveZ: 0,
          cameraYaw,
          jumpHeld: false,
          jumpPressed: false,
          dashPressed: false,
        },
        {
          grounded: false,
          surface: 'metal',
          platformVelocity: [0, 0, 0],
          windForce: [0, 0, 0],
          bounceImpulse: 0,
          headBonked: false,
        },
      );
      if (this.controller.state.deadTimer <= 0) {
        this.teleport(this.respawnPos);
        this.bus.emit('player:respawn', { pos: this.respawnPos });
      }
      this.fsm.update(
        { movement: this.controller.state, horizontalSpeed: 0, inputActive: false },
        dt,
      );
      return;
    }

    this.prevPos.copy(this.currPos);
    const feetPos: Vec3 = [this.currPos.x, this.currPos.y, this.currPos.z];
    if (
      world.checkHazardIntersection(
        feetPos,
        CONFIG.player.capsuleHalfHeight,
        CONFIG.player.capsuleRadius,
        this.collider,
      )
    ) {
      this.kill('hazard');
      return;
    }

    const platInfo =
      this.lastTouchedHandle >= 0
        ? world.getPlatformInfo(this.lastTouchedHandle)
        : {
            surface: 'metal' as const,
            velocity: [0, 0, 0] as Vec3,
            bounceImpulse: 0,
            isHazard: false,
            onTouched: () => {},
          };

    const groundedNow = this.charController.computedGrounded();
    const windForce = world.sampleWind(feetPos);

    const stepRes = this.controller.step(
      dt,
      this.currPos.y,
      {
        moveX: input.moveX,
        moveZ: input.moveZ,
        cameraYaw,
        jumpHeld: input.jumpHeld,
        jumpPressed: input.jumpPressed,
        dashPressed: input.dashPressed,
      },
      {
        grounded: groundedNow,
        surface: groundedNow ? platInfo.surface : 'metal',
        platformVelocity: groundedNow ? platInfo.velocity : [0, 0, 0],
        windForce,
        bounceImpulse: groundedNow ? platInfo.bounceImpulse : 0,
        headBonked: this.headBonked,
      },
    );
    this.headBonked = false;

    // Execute Rapier sweep collision query.
    this.charController.computeColliderMovement(this.collider, {
      x: stepRes.desiredDelta[0],
      y: stepRes.desiredDelta[1],
      z: stepRes.desiredDelta[2],
    });
    const corrected = this.charController.computedMovement();
    const t = this.body.translation();
    const nextX = t.x + corrected.x;
    const nextY = t.y + corrected.y;
    const nextZ = t.z + corrected.z;
    this.body.setNextKinematicTranslation({ x: nextX, y: nextY, z: nextZ });

    const feetOffset = CONFIG.player.capsuleHalfHeight + CONFIG.player.capsuleRadius;
    this.currPos.set(nextX, nextY - feetOffset, nextZ);

    // Inspect contacted colliders for surface, hazards, ceiling bonks, crumbling, and fake triggers.
    this.lastTouchedHandle = -1;
    const numCols = this.charController.numComputedCollisions();
    for (let i = 0; i < numCols; i += 1) {
      const col = this.charController.computedCollision(i);
      const hitCol = col?.collider;
      if (!hitCol) continue;
      const info = world.getPlatformInfo(hitCol.handle);
      if (info.isHazard) {
        this.kill('hazard');
        return;
      }
      if (col.normal1 && col.normal1.y > 0.5) {
        this.lastTouchedHandle = hitCol.handle;
        info.onTouched();
      } else if (col.normal1 && col.normal1.y < -0.5) {
        this.headBonked = true;
        if (this.controller.state.vy > 0) this.controller.state.vy = 0;
      }
    }

    const posTuple: Vec3 = [this.currPos.x, this.currPos.y, this.currPos.z];
    if (this.charController.computedGrounded() && this.lastTouchedHandle < 0) {
      const groundHandle = world.sampleGroundHandleBelow(posTuple, this.collider);
      if (groundHandle >= 0) {
        this.lastTouchedHandle = groundHandle;
        world.getPlatformInfo(groundHandle).onTouched();
      }
    }
    if (
      world.checkHazardIntersection(
        posTuple,
        CONFIG.player.capsuleHalfHeight,
        CONFIG.player.capsuleRadius,
        this.collider,
      )
    ) {
      this.kill('hazard');
      return;
    }
    this.highestReachedY = Math.max(this.highestReachedY, this.currPos.y);

    if (stepRes.jumped) {
      this.view.pulseSquash(0.32);
      this.bus.emit('player:jump', {
        pos: posTuple,
        consecutiveAirJumps: this.controller.state.consecutiveAirJumps,
      });
    }
    if (stepRes.dashed) {
      this.view.pulseSquash(0.22);
      this.bus.emit('player:dash', {
        pos: posTuple,
        dir: [this.controller.state.dashDirX, 0, this.controller.state.dashDirZ],
      });
    }
    if (stepRes.bounced) {
      this.view.pulseSquash(0.42);
      this.bus.emit('player:bounce', { pos: posTuple, impulse: platInfo.bounceImpulse });
    }
    if (stepRes.landed) {
      const squash = -Math.min(0.42, stepRes.impactSpeed * 0.02);
      this.view.pulseSquash(squash);
      this.bus.emit('player:land', {
        pos: posTuple,
        impactSpeed: stepRes.impactSpeed,
        surface: platInfo.surface,
        fallDistance: stepRes.fallDistance,
      });
      if (stepRes.fallDistance >= CONFIG.player.bigFallHeight) {
        this.bus.emit('player:bigFall', {
          lostMeters: Math.round(stepRes.fallDistance),
          currentHeight: Math.max(0, this.currPos.y),
        });
      }
    }

    // Footstep cadence tied to horizontal run speed.
    if (this.controller.state.grounded && stepRes.horizontalSpeed > 1.2) {
      this.stepAccum += dt * (1.5 + stepRes.horizontalSpeed * 0.25);
      if (this.stepAccum >= 1) {
        this.stepAccum = 0;
        this.bus.emit('player:footstep', {
          pos: posTuple,
          surface: this.controller.state.surface,
          leftFoot: this.leftFootNext,
        });
        this.leftFootNext = !this.leftFootNext;
      }
    } else {
      this.stepAccum = 0.6;
    }

    // Check DashOrbs, Checkpoints, and Goal.
    const triggers = world.checkTriggers(posTuple);
    if (triggers.collectedOrb) {
      this.controller.rechargeDash();
      this.bus.emit('orb:collected', { pos: posTuple });
    }
    if (triggers.checkpoint) {
      if (!triggers.checkpoint.fake && triggers.checkpoint.order > this.highestCheckpointOrder) {
        this.highestCheckpointOrder = triggers.checkpoint.order;
        this.setRespawn(triggers.checkpoint.pos);
        this.view.celebrate();
      }
      if (triggers.checkpoint.fake || triggers.checkpoint.order >= this.highestCheckpointOrder) {
        this.bus.emit('checkpoint:reached', triggers.checkpoint);
      }
    }
    if (triggers.reachedGoal) {
      this.view.celebrate();
      this.bus.emit('level:complete', {
        levelId: '',
        timeSec: 0,
        falls: 0,
        isNewBest: false,
      });
    }

    // Void out-of-bounds check.
    if (this.currPos.y < CONFIG.sim.fallVoidOffset) {
      this.kill('void');
      return;
    }

    this.fsm.update(
      {
        movement: this.controller.state,
        horizontalSpeed: stepRes.horizontalSpeed,
        inputActive: Math.hypot(input.moveX, input.moveZ) > 0.05,
      },
      dt,
    );
  }

  /** Interpolates render transform and updates VOLT's procedural animation. */
  public renderUpdate(alpha: number, dt: number, world: PlayerWorldQuery): void {
    this.interpPos.lerpVectors(this.prevPos, this.currPos, alpha);
    this.view.root.position.copy(this.interpPos);
    const s = this.controller.state;
    this.view.update(
      dt,
      this.fsm.state,
      s.vx,
      s.vy,
      s.vz,
      Math.max(0, this.interpPos.y),
      world.levelHeightM,
      s.facingYaw,
    );

    const groundY = world.sampleGroundBelow(
      [this.interpPos.x, this.interpPos.y, this.interpPos.z],
      this.collider,
    );
    const heightAbove = Math.max(0, this.interpPos.y - groundY);
    this.view.updateBlobShadow(this.interpPos.x, groundY, this.interpPos.z, heightAbove);
  }

  /** Returns the current interpolated world position of VOLT's feet. */
  public getRenderPosition(): THREE.Vector3 {
    return this.interpPos;
  }

  /** Triggers death shatter animation and emits player:dead event. */
  public kill(reason: 'void' | 'hazard' | 'respawn'): void {
    if (this.controller.state.dead) return;
    this.controller.triggerDeath();
    this.bus.emit('player:dead', {
      pos: [this.currPos.x, this.currPos.y, this.currPos.z],
      reason,
    });
  }

  /** Disposes VOLT's GPU resources. */
  public dispose(): void {
    this.detachFromWorld();
    this.view.dispose();
  }
}
