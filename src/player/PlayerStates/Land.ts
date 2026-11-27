import type { PlayerStateName } from '../../core/EventBus';
import type { StateHandler } from '../../core/StateMachine';
import { resolveGroundOrAirTransition, type PlayerStateContext } from './types';

/** Brief squash-and-recover state upon touching down. */
export const LandState: StateHandler<PlayerStateName, PlayerStateContext> = {
  name: 'land',
  onUpdate(ctx) {
    return resolveGroundOrAirTransition(ctx);
  },
};
