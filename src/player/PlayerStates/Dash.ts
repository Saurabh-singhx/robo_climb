import type { PlayerStateName } from '../../core/EventBus';
import type { StateHandler } from '../../core/StateMachine';
import { resolveGroundOrAirTransition, type PlayerStateContext } from './types';

/** High-speed horizontal air dash state. */
export const DashState: StateHandler<PlayerStateName, PlayerStateContext> = {
  name: 'dash',
  onUpdate(ctx) {
    return resolveGroundOrAirTransition(ctx);
  },
};
