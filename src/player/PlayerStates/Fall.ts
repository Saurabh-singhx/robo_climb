import type { PlayerStateName } from '../../core/EventBus';
import type { StateHandler } from '../../core/StateMachine';
import { resolveGroundOrAirTransition, type PlayerStateContext } from './types';

/** Fall state while descending; drives arm-flailing and surprised visor eyes. */
export const FallState: StateHandler<PlayerStateName, PlayerStateContext> = {
  name: 'fall',
  onUpdate(ctx) {
    return resolveGroundOrAirTransition(ctx);
  },
};
