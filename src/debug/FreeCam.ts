import * as THREE from 'three';
import type { InputSnapshot } from '../core/Input';

/**
 * Noclip free-flying camera (F2 or Photo Mode) for inspecting levels,
 * composing screenshots, and testing platform sightlines.
 */
export class FreeCam {
  public active = false;
  private yaw = 0;
  private pitch = 0;
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

  /** Enables or disables FreeCam, syncing orientation from the current camera. */
  public setActive(active: boolean, camera: THREE.PerspectiveCamera): void {
    this.active = active;
    if (active) {
      const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      this.yaw = euler.y;
      this.pitch = euler.x;
    }
  }

  /** Moves the camera freely along look axes using WASD + Space (up) / C (down) / Shift (fast). */
  public update(dt: number, input: InputSnapshot, camera: THREE.PerspectiveCamera): void {
    if (!this.active) return;
    this.yaw -= input.lookDeltaX;
    this.pitch = THREE.MathUtils.clamp(this.pitch - input.lookDeltaY, -1.48, 1.48);

    camera.rotation.order = 'YXZ';
    camera.rotation.y = this.yaw;
    camera.rotation.x = this.pitch;

    const speed = input.sprintHeld ? 38 : 18;
    this.forward.set(0, 0, -1).applyEuler(camera.rotation);
    this.right.set(1, 0, 0).applyEuler(camera.rotation);

    camera.position.addScaledVector(this.forward, -input.moveZ * speed * dt);
    camera.position.addScaledVector(this.right, input.moveX * speed * dt);
    if (input.jumpHeld) camera.position.y += speed * 0.7 * dt;
    if (input.descendHeld) camera.position.y -= speed * 0.7 * dt;
  }
}
