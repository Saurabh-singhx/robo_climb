/** Interface implemented by every state managed by StateMachine. */
export interface StateHandler<TState extends string, TContext> {
  readonly name: TState;
  onEnter?(ctx: TContext, prev: TState | null): void;
  onUpdate?(ctx: TContext, dt: number): TState | null | void;
  onExit?(ctx: TContext, next: TState): void;
}

/**
 * Generic finite state machine used for both high-level game flow
 * and VOLT's character state transitions.
 */
export class StateMachine<TState extends string, TContext> {
  private readonly states = new Map<TState, StateHandler<TState, TContext>>();
  private current: TState;
  private readonly onTransition?: (from: TState, to: TState) => void;

  public constructor(
    initial: TState,
    handlers: readonly StateHandler<TState, TContext>[],
    onTransition?: (from: TState, to: TState) => void,
  ) {
    for (const handler of handlers) {
      this.states.set(handler.name, handler);
    }
    this.current = initial;
    this.onTransition = onTransition;
  }

  /** Returns the currently active state name. */
  public get state(): TState {
    return this.current;
  }

  /** Enters the initial state once context is ready. */
  public start(ctx: TContext): void {
    this.states.get(this.current)?.onEnter?.(ctx, null);
  }

  /** Transitions to `next` if different from current state. */
  public transition(next: TState, ctx: TContext): void {
    if (next === this.current) return;
    const prev = this.current;
    this.states.get(prev)?.onExit?.(ctx, next);
    this.current = next;
    this.states.get(next)?.onEnter?.(ctx, prev);
    this.onTransition?.(prev, next);
  }

  /** Runs current state's update hook and transitions if a next state is returned. */
  public update(ctx: TContext, dt: number): void {
    const next = this.states.get(this.current)?.onUpdate?.(ctx, dt);
    if (next && next !== this.current) {
      this.transition(next, ctx);
    }
  }
}
