import { DashState } from './Dash';
import { DeadState } from './Dead';
import { FallState } from './Fall';
import { IdleState } from './Idle';
import { JumpState } from './Jump';
import { LandState } from './Land';
import { RunState } from './Run';
import { SlideState } from './Slide';
import type { PlayerStateName } from '../../core/EventBus';
import type { StateHandler } from '../../core/StateMachine';
import type { PlayerStateContext } from './types';

/** Ordered list of all VOLT character state handlers. */
export const ALL_PLAYER_STATES: readonly StateHandler<PlayerStateName, PlayerStateContext>[] = [
  IdleState,
  RunState,
  JumpState,
  FallState,
  LandState,
  SlideState,
  DashState,
  DeadState,
];

export type { PlayerStateContext } from './types';
