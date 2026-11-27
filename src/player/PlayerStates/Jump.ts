import type { PlayerStateName } from '../../core/EventBus';
import type { StateHandler } from '../../core/StateMachine';
import { resolveGroundOrAirTransition, type PlayerStateContext } from './types';

/** Jump state while ascending through the air. */
export const JumpState: StateHandler<PlayerStateName, PlayerStateContext> = {
  name: 'jump',
  onUpdate(ctx) {
    return resolveGroundOrAirTransition(ctx);
  },
};
