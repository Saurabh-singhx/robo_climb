import type { PlayerStateName } from '../../core/EventBus';
import type { StateHandler } from '../../core/StateMachine';
import { resolveGroundOrAirTransition, type PlayerStateContext } from './types';

/** Run state when VOLT moves across non-ice surfaces. */
export const RunState: StateHandler<PlayerStateName, PlayerStateContext> = {
  name: 'run',
  onUpdate(ctx) {
    return resolveGroundOrAirTransition(ctx);
  },
};
