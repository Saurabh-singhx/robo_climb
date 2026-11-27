import type { SurfaceKind, UserSettings } from './Config';

/** 3D vector tuple used across pure events and level data. */
export type Vec3 = readonly [number, number, number];

/** Player state identifier used across FSM, view, audio, and debug overlay. */
export type PlayerStateName = 'idle' | 'run' | 'jump' | 'fall' | 'land' | 'slide' | 'dash' | 'dead';

/** High-level game flow states. */
export type GameFlowState = 'title' | 'playing' | 'paused' | 'results' | 'photo';

/** Strongly-typed event map connecting decoupled game systems. */
export interface GameEventMap {
  'game:stateChanged': { from: GameFlowState; to: GameFlowState };
  'level:loaded': { levelId: string; name: string; heightM: number; parTimeSec: number };
  'level:complete': { levelId: string; timeSec: number; falls: number; isNewBest: boolean };
  'player:jump': { pos: Vec3; consecutiveAirJumps: number };
  'player:land': { pos: Vec3; impactSpeed: number; surface: SurfaceKind; fallDistance: number };
  'player:dash': { pos: Vec3; dir: Vec3 };
  'player:footstep': { pos: Vec3; surface: SurfaceKind; leftFoot: boolean };
  'player:bounce': { pos: Vec3; impulse: number };
  'player:dead': { pos: Vec3; reason: 'void' | 'hazard' | 'respawn' };
  'player:respawn': { pos: Vec3 };
  'player:bigFall': { lostMeters: number; currentHeight: number };
  'player:stateChanged': { from: PlayerStateName; to: PlayerStateName };
  'checkpoint:reached': { pos: Vec3; order: number; fake: boolean };
  'orb:collected': { pos: Vec3 };
  'platform:crumbleStart': { pos: Vec3 };
  'platform:crumbleBreak': { pos: Vec3 };
  'platform:fakeReveal': { pos: Vec3 };
  'milestone:reached': { meters: number };
  'settings:changed': { settings: UserSettings };
  'ui:hover': { id: string };
  'ui:click': { id: string };
  'toast:show': { text: string; kind: 'info' | 'taunt' | 'milestone' };
}

type Listener<T> = (payload: T) => void;

/**
 * Typed publish/subscribe event bus.
 * Systems communicate through events instead of holding direct circular references.
 */
export class EventBus {
  private readonly listeners = new Map<keyof GameEventMap, Set<Listener<unknown>>>();

  /** Subscribe to a typed event. Returns an unsubscribe function. */
  public on<K extends keyof GameEventMap>(
    event: K,
    listener: Listener<GameEventMap[K]>,
  ): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set<Listener<unknown>>();
      this.listeners.set(event, set);
    }
    const wrapped = listener as Listener<unknown>;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  /** Emit a typed event to all current subscribers. */
  public emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      (fn as Listener<GameEventMap[K]>)(payload);
    }
  }

  /** Remove all listeners (used on teardown or tests). */
  public clear(): void {
    this.listeners.clear();
  }
}
