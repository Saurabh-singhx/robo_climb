import type { PlayerStateName } from '../../core/EventBus';
import type { MovementState } from '../PlayerController';

/** Read-only context passed into every PlayerState handler. */
export interface PlayerStateContext {
  readonly movement: MovementState;
  readonly horizontalSpeed: number;
  readonly inputActive: boolean;
}

/** Shared transition helper for grounded states. */
export function resolveGroundOrAirTransition(ctx: PlayerStateContext): PlayerStateName | null {
  const m = ctx.movement;
  if (m.dead) return 'dead';
  if (m.dashTimer > 0) return 'dash';
  if (!m.grounded) return m.vy > 0.5 ? 'jump' : 'fall';
  if (m.landTimer > 0) return 'land';
  if (m.surface === 'ice' && ctx.horizontalSpeed > 0.8) return 'slide';
  if (ctx.horizontalSpeed > 0.35) return 'run';
  return 'idle';
}
