import type { PlayerStateName } from '../../core/EventBus';
import type { StateHandler } from '../../core/StateMachine';
import { resolveGroundOrAirTransition, type PlayerStateContext } from './types';

/** Idle state when VOLT stands still on solid ground. */
export const IdleState: StateHandler<PlayerStateName, PlayerStateContext> = {
  name: 'idle',
  onUpdate(ctx) {
    return resolveGroundOrAirTransition(ctx);
  },
};
