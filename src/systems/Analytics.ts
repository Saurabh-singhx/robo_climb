import type { LevelDefinition } from '../world/LevelTypes';

export type AnalyticsPrimitive = string | number | boolean;
export type AnalyticsProperties = Record<string, AnalyticsPrimitive | undefined>;

export interface AnalyticsClient {
  capture(event: string, properties?: Record<string, AnalyticsPrimitive>): void;
  register?(properties: Record<string, AnalyticsPrimitive>): void;
}

export interface AnalyticsInitOptions {
  key?: string;
  host?: string;
  client?: AnalyticsClient;
}

const GAME_ID = 'robo_climb';
const DEFAULT_POSTHOG_HOST = 'https://us.i.posthog.com';

let activeClient: AnalyticsClient | null = null;
let initialized = false;
let pendingEvents: Array<{ event: string; properties?: Record<string, AnalyticsPrimitive> }> = [];

/** Removes undefined values so event payloads stay clean and strictly typed. */
function sanitizeProperties(
  properties?: AnalyticsProperties,
): Record<string, AnalyticsPrimitive> | undefined {
  if (!properties) return undefined;
  const clean: Record<string, AnalyticsPrimitive> = {};
  let hasKeys = false;
  for (const [k, v] of Object.entries(properties)) {
    if (v !== undefined) {
      clean[k] = v;
      hasKeys = true;
    }
  }
  return hasKeys ? clean : undefined;
}

/**
 * Initializes PostHog once when VITE_POSTHOG_KEY is configured.
 * Disables autocapture and session recording to avoid overhead during 60 Hz 3D gameplay.
 */
export function initAnalytics(options: AnalyticsInitOptions = {}): boolean {
  if (initialized) return true;

  const key = (options.key ?? import.meta.env.VITE_POSTHOG_KEY ?? '').trim();
  if (!key) return false;

  if (options.client) {
    activeClient = options.client;
    activeClient.register?.({ game: GAME_ID });
    initialized = true;
    return true;
  }

  if (typeof window === 'undefined') return false;

  const host = (options.host ?? import.meta.env.VITE_POSTHOG_HOST ?? DEFAULT_POSTHOG_HOST).trim();
  initialized = true;
  // Defer analytics chunk download & initialization past first paint.
  setTimeout(() => {
    void import('posthog-js')
      .then(({ default: posthog }) => {
        if (!initialized || activeClient) return;
        posthog.init(key, {
          api_host: host || DEFAULT_POSTHOG_HOST,
          autocapture: false,
          disable_session_recording: true,
          capture_pageview: true,
          capture_pageleave: true,
          persistence: 'localStorage',
        });
        posthog.register({ game: GAME_ID });
        activeClient = posthog;
        for (const item of pendingEvents) {
          posthog.capture(item.event, item.properties);
        }
        pendingEvents = [];
      })
      .catch(() => {
        pendingEvents = [];
      });
  }, 0);
  return true;
}

/** Resets analytics state; intended for unit tests. */
export function resetAnalyticsForTests(): void {
  activeClient = null;
  initialized = false;
  pendingEvents = [];
}

/** Emits a named analytics event when analytics is active. */
export function trackEvent(event: string, properties?: AnalyticsProperties): void {
  if (!initialized) return;
  const clean = sanitizeProperties(properties);
  if (!activeClient) {
    if (pendingEvents.length < 32) {
      pendingEvents.push({ event, properties: clean });
    }
    return;
  }
  activeClient.capture(event, clean);
}

function isDailyLevel(level: Pick<LevelDefinition, 'id'>): boolean {
  return level.id.startsWith('daily-');
}

/** Tracks when a player starts or restarts a tower level or Daily Tower. */
export function trackLevelStarted(
  level: Pick<LevelDefinition, 'id' | 'name' | 'index'>,
  touchDevice: boolean,
  isRestart = false,
): void {
  trackEvent('level_started', {
    levelId: level.id,
    levelName: level.name,
    levelIndex: level.index,
    isDaily: isDailyLevel(level),
    isRestart,
    touchDevice,
  });
}

/** Tracks when a player reaches the summit goal of a level. */
export function trackLevelCompleted(
  level: Pick<LevelDefinition, 'id' | 'name' | 'index'>,
  timeSec: number,
  falls: number,
  isNewBest: boolean,
): void {
  trackEvent('level_completed', {
    levelId: level.id,
    levelName: level.name,
    levelIndex: level.index,
    isDaily: isDailyLevel(level),
    timeSec: Math.round(timeSec * 100) / 100,
    falls,
    isNewBest,
  });
}
