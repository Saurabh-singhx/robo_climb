import type { PlayerStateName } from '../../core/EventBus';
import type { StateHandler } from '../../core/StateMachine';
import type { PlayerStateContext } from './types';

/** Shattered/powered-down state until respawn triggers. */
export const DeadState: StateHandler<PlayerStateName, PlayerStateContext> = {
  name: 'dead',
  onUpdate(ctx) {
    return ctx.movement.dead ? null : 'idle';
  },
};
