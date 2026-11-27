import type { PlayerStateName } from '../../core/EventBus';
import type { StateHandler } from '../../core/StateMachine';
import { resolveGroundOrAirTransition, type PlayerStateContext } from './types';

/** Low-friction sliding state on ice platforms. */
export const SlideState: StateHandler<PlayerStateName, PlayerStateContext> = {
  name: 'slide',
  onUpdate(ctx) {
    return resolveGroundOrAirTransition(ctx);
  },
};
