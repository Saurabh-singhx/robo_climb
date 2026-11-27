import * as THREE from 'three';
import { CONFIG } from '../core/Config';
import type { Vec3 } from '../core/EventBus';

/**
 * Third-person orbit camera rig with dynamic FOV kicks on dash/falls,
 * collision pullback, trauma screen shake offsets, and smooth target tracking.
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  public yaw = 0;
  public pitch = 0.28;

  private baseFov: number = CONFIG.camera.defaultFov;
  private currentFov: number = CONFIG.camera.defaultFov;
  private readonly target = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private readonly currentPos = new THREE.Vector3(0, 4, 8);
  private readonly rayDir = new THREE.Vector3();

  public constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.defaultFov, aspect, 0.15, 700);
  }

  /** Updates base FOV from settings. */
  public setBaseFov(fov: number): void {
    this.baseFov = fov;
  }

  /** Snaps camera behind spawn point when loading a level. */
  public snapTo(pos: THREE.Vector3, yaw = 0): void {
    this.yaw = yaw;
    this.pitch = 0.28;
    this.target.set(pos.x, pos.y + CONFIG.camera.heightOffset, pos.z);
    this.computeOrbitPosition(this.currentPos, CONFIG.camera.distance);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.target);
  }

  /** Applies mouse/gamepad/touch orbit deltas clamped to vertical pitch limits. */
  public applyLook(deltaX: number, deltaY: number): void {
    this.yaw -= deltaX;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + deltaY,
      CONFIG.camera.minPitch,
      CONFIG.camera.maxPitch,
    );
  }

  /** Updates camera transform, collision pullback, FOV kick, and screen shake offset. */
  public update(
    dt: number,
    playerPos: THREE.Vector3,
    isDashing: boolean,
    fallSpeed: number,
    shakeOffset: THREE.Vector3,
    raycastPullback?: (origin: Vec3, dir: Vec3, maxDist: number) => number | null,
  ): void {
    this.target.set(playerPos.x, playerPos.y + CONFIG.camera.heightOffset, playerPos.z);
    let orbitDist: number = CONFIG.camera.distance;
    this.computeOrbitPosition(this.desiredPos, orbitDist);

    if (raycastPullback) {
      this.rayDir.subVectors(this.desiredPos, this.target).normalize();
      const hitDist = raycastPullback(
        [this.target.x, this.target.y, this.target.z],
        [this.rayDir.x, this.rayDir.y, this.rayDir.z],
        orbitDist,
      );
      if (hitDist !== null && hitDist < orbitDist) {
        orbitDist = Math.max(CONFIG.camera.minDistance, hitDist - 0.35);
        this.computeOrbitPosition(this.desiredPos, orbitDist);
      }
    }

    const alpha = 1 - Math.exp(-CONFIG.camera.smoothSpeed * dt);
    this.currentPos.lerp(this.desiredPos, alpha);

    this.camera.position.copy(this.currentPos).add(shakeOffset);
    this.camera.lookAt(this.target);

    const fallRatio = THREE.MathUtils.clamp(
      (fallSpeed - 12) / (CONFIG.player.maxFallSpeed - 12),
      0,
      1,
    );
    const targetFov =
      this.baseFov +
      (isDashing ? CONFIG.camera.dashFovBoost : 0) +
      fallRatio * CONFIG.camera.fallFovBoost;

    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 10));
    if (Math.abs(this.camera.fov - this.currentFov) > 0.02) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Updates projection matrix on viewport resize. */
  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  private computeOrbitPosition(out: THREE.Vector3, dist: number): void {
    const horiz = Math.cos(this.pitch) * dist;
    out.set(
      this.target.x + Math.sin(this.yaw) * horiz,
      this.target.y + Math.sin(this.pitch) * dist,
      this.target.z + Math.cos(this.yaw) * horiz,
    );
  }
}
