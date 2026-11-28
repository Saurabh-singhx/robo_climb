import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/core/Config';
import {
  computeTouchJoystickState,
  createDragLookTracker,
  stepDragLookTracker,
} from '../../src/core/TouchControls';
import { CameraRig } from '../../src/player/CameraRig';
import { PlayerController } from '../../src/player/PlayerController';

const flatGround = {
  grounded: true,
  surface: 'metal' as const,
  platformVelocity: [0, 0, 0] as const,
  windForce: [0, 0, 0] as const,
  bounceImpulse: 0,
  headBonked: false,
};

const midAir = {
  ...flatGround,
  grounded: false,
};

describe('Mobile Touch Joystick & Controls Logic', () => {
  const R = 50;

  it('returns neutral inside inner deadzone and guards invalid radius or NaN inputs', () => {
    expect(computeTouchJoystickState(0, 0, R)).toMatchObject({ moveX: 0, moveZ: 0, active: false });
    expect(computeTouchJoystickState(4, -4, R)).toMatchObject({
      moveX: 0,
      moveZ: 0,
      active: false,
    });
    expect(computeTouchJoystickState(30, 0, 0)).toMatchObject({
      moveX: 0,
      moveZ: 0,
      active: false,
    });
    expect(computeTouchJoystickState(Number.NaN, 10, R)).toMatchObject({
      moveX: 0,
      moveZ: 0,
      active: false,
    });
  });

  it('clamps visual knob offset strictly within maxRadius', () => {
    const out = computeTouchJoystickState(140, -140, R);
    expect(Math.hypot(out.knobX, out.knobY)).toBeCloseTo(R, 4);
    expect(Math.hypot(out.moveX, out.moveZ)).toBeCloseTo(1, 4);
  });

  it('maps cardinal and diagonal analog vectors accurately with directional indicators', () => {
    const forward = computeTouchJoystickState(0, -R, R);
    expect(forward.moveX).toBeCloseTo(0, 4);
    expect(forward.moveZ).toBeCloseTo(-1, 4);
    expect(forward.up).toBe(true);
    expect(forward.down).toBe(false);

    const right = computeTouchJoystickState(R, 0, R);
    expect(right.moveX).toBeCloseTo(1, 4);
    expect(right.moveZ).toBeCloseTo(0, 4);
    expect(right.right).toBe(true);

    const diag = computeTouchJoystickState(-R, R, R);
    expect(diag.left).toBe(true);
    expect(diag.down).toBe(true);
    expect(Math.hypot(diag.moveX, diag.moveZ)).toBeCloseTo(1, 4);
  });

  it('integrates joystick steering, Jump hold, and Air Dash cleanly with PlayerController', () => {
    const ctrl = new PlayerController(CONFIG);
    ctrl.step(
      1 / 60,
      0,
      {
        moveX: 0,
        moveZ: 0,
        cameraYaw: 0,
        jumpHeld: false,
        jumpPressed: false,
        dashPressed: false,
      },
      flatGround,
    );

    const stickForward = computeTouchJoystickState(0, -R, R);
    const jumpRes = ctrl.step(
      1 / 60,
      0,
      {
        moveX: stickForward.moveX,
        moveZ: stickForward.moveZ,
        cameraYaw: 0,
        jumpHeld: true,
        jumpPressed: true,
        dashPressed: false,
      },
      flatGround,
    );
    expect(jumpRes.jumped).toBe(true);
    expect(ctrl.state.vz).toBeLessThan(0);

    const dashRes = ctrl.step(
      1 / 60,
      1,
      {
        moveX: stickForward.moveX,
        moveZ: stickForward.moveZ,
        cameraYaw: 0,
        jumpHeld: true,
        jumpPressed: false,
        dashPressed: true,
      },
      midAir,
    );
    expect(dashRes.dashed).toBe(true);
    expect(ctrl.state.dashAvailable).toBe(false);
    expect(Math.hypot(ctrl.state.vx, ctrl.state.vz)).toBeCloseTo(CONFIG.player.dashSpeed, 3);
  });

  it('supports drag-to-look while holding Jump/Dash buttons without tap jitter', () => {
    const tracker = createDragLookTracker(300, 200, false);
    // Tiny 2px tap jitter does not trigger camera rotation
    expect(stepDragLookTracker(tracker, 302, 201, 1)).toBeNull();
    expect(tracker.active).toBe(false);

    // Dragging beyond slop while holding Jump emits scaled deltas and rotates CameraRig
    const delta = stepDragLookTracker(tracker, 340, 180, 1.5);
    expect(delta).not.toBeNull();
    expect(delta!.dx).toBeGreaterThan(0);
    expect(delta!.dy).toBeLessThan(0);

    const rig = new CameraRig(16 / 9);
    const initialYaw = rig.yaw;
    rig.applyLook(delta!.dx, delta!.dy);
    expect(rig.yaw).toBeLessThan(initialYaw);

    // Dedicated look surface responds immediately (slop = 0) and ignores NaN
    const surface = createDragLookTracker(100, 100, true);
    expect(stepDragLookTracker(surface, Number.NaN, 100, 1, 0)).toBeNull();
    const sDelta = stepDragLookTracker(surface, 120, 110, 1, 0);
    expect(sDelta).not.toBeNull();
    expect(sDelta!.dx).toBeCloseTo(20 * 0.0052, 6);
    expect(sDelta!.dy).toBeCloseTo(10 * 0.0052, 6);
  });
});
