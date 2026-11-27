import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/core/Config';
import { computeJumpCapabilities, PlayerController } from '../../src/player/PlayerController';

const idleInput = {
  moveX: 0,
  moveZ: 0,
  cameraYaw: 0,
  jumpHeld: false,
  jumpPressed: false,
  dashPressed: false,
};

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

describe('PlayerController movement mechanics', () => {
  it('supports coyote time immediately after walking off a ledge', () => {
    const ctrl = new PlayerController(CONFIG);
    ctrl.step(1 / 60, 0, idleInput, flatGround);
    // Step 3 frames (~50ms) off the ledge — still inside 100ms coyote window.
    for (let i = 0; i < 3; i += 1) {
      ctrl.step(1 / 60, 0, idleInput, midAir);
    }
    const res = ctrl.step(1 / 60, 0, { ...idleInput, jumpHeld: true, jumpPressed: true }, midAir);
    expect(res.jumped).toBe(true);
    expect(ctrl.state.vy).toBeGreaterThan(10);
  });

  it('buffers a jump pressed slightly before touching ground', () => {
    const ctrl = new PlayerController(CONFIG);
    ctrl.step(1 / 60, 2, { ...idleInput, jumpHeld: true, jumpPressed: true }, midAir);
    // Land 3 frames later (~50ms < 120ms buffer) -> should jump immediately.
    const res = ctrl.step(1 / 60, 0, { ...idleInput, jumpHeld: true }, flatGround);
    expect(res.jumped).toBe(true);
  });

  it('produces shorter jump height when Space is released early (variable jump)', () => {
    const holdCtrl = new PlayerController(CONFIG);
    const tapCtrl = new PlayerController(CONFIG);
    holdCtrl.step(1 / 60, 0, idleInput, flatGround);
    tapCtrl.step(1 / 60, 0, idleInput, flatGround);

    holdCtrl.step(1 / 60, 0, { ...idleInput, jumpHeld: true, jumpPressed: true }, flatGround);
    tapCtrl.step(1 / 60, 0, { ...idleInput, jumpHeld: true, jumpPressed: true }, flatGround);

    let yHold = 0;
    let yTap = 0;
    for (let i = 0; i < 30; i += 1) {
      const rH = holdCtrl.step(1 / 60, yHold, { ...idleInput, jumpHeld: true }, midAir);
      const rT = tapCtrl.step(1 / 60, yTap, { ...idleInput, jumpHeld: false }, midAir);
      yHold += rH.desiredDelta[1];
      yTap += rT.desiredDelta[1];
    }
    expect(yHold).toBeGreaterThan(yTap + 0.6);
  });

  it('inherits moving platform velocity on jump and applies ice low friction', () => {
    const ctrl = new PlayerController(CONFIG);
    const movingEnv = { ...flatGround, platformVelocity: [4, 0, 0] as const };
    ctrl.step(1 / 60, 0, idleInput, movingEnv);
    const jumpRes = ctrl.step(
      1 / 60,
      0,
      { ...idleInput, jumpHeld: true, jumpPressed: true },
      movingEnv,
    );
    expect(jumpRes.jumped).toBe(true);
    expect(ctrl.state.vx).toBeGreaterThan(3.5);

    const iceCtrl = new PlayerController(CONFIG);
    iceCtrl.step(1 / 60, 0, { ...idleInput, moveX: 1 }, { ...flatGround, surface: 'ice' });
    const metalCtrl = new PlayerController(CONFIG);
    metalCtrl.step(1 / 60, 0, { ...idleInput, moveX: 1 }, flatGround);
    expect(Math.abs(iceCtrl.state.vx)).toBeLessThan(Math.abs(metalCtrl.state.vx));
  });

  it('allows one air dash recharged on landing or DashOrb', () => {
    const ctrl = new PlayerController(CONFIG);
    const d1 = ctrl.step(1 / 60, 5, { ...idleInput, dashPressed: true }, midAir);
    expect(d1.dashed).toBe(true);
    // Exhaust dash timer
    for (let i = 0; i < 15; i += 1) ctrl.step(1 / 60, 5, idleInput, midAir);
    const d2 = ctrl.step(1 / 60, 5, { ...idleInput, dashPressed: true }, midAir);
    expect(d2.dashed).toBe(false);

    ctrl.rechargeDash();
    const d3 = ctrl.step(1 / 60, 5, { ...idleInput, dashPressed: true }, midAir);
    expect(d3.dashed).toBe(true);
  });

  it('computes consistent jump capabilities from Config', () => {
    const caps = computeJumpCapabilities(CONFIG);
    expect(caps.maxJumpHeight).toBeGreaterThan(2.4);
    expect(caps.maxJumpWithDashDist).toBeGreaterThan(caps.maxJumpDist);
  });

  it('zeros upward velocity immediately when headBonked is true', () => {
    const ctrl = new PlayerController(CONFIG);
    ctrl.step(1 / 60, 0, idleInput, flatGround);
    ctrl.step(1 / 60, 0, { ...idleInput, jumpHeld: true, jumpPressed: true }, flatGround);
    expect(ctrl.state.vy).toBeGreaterThan(5);
    ctrl.step(1 / 60, 1, { ...idleInput, jumpHeld: true }, { ...midAir, headBonked: true });
    expect(ctrl.state.vy).toBeLessThanOrEqual(0);
  });
});
