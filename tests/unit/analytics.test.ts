import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  initAnalytics,
  resetAnalyticsForTests,
  trackEvent,
  trackLevelCompleted,
  trackLevelStarted,
} from '../../src/systems/Analytics';

describe('Analytics', () => {
  beforeEach(() => {
    resetAnalyticsForTests();
  });

  it('stays a no-op when no PostHog key is provided', () => {
    const capture = vi.fn();
    expect(initAnalytics({ key: '', client: { capture } })).toBe(false);
    trackEvent('level_started', { levelId: 'level-1' });
    expect(capture).not.toHaveBeenCalled();
  });

  it('initializes once with a key, registers game super-property, and strips undefined properties', () => {
    const capture = vi.fn();
    const register = vi.fn();
    expect(initAnalytics({ key: 'phc_test_key', client: { capture, register } })).toBe(true);
    expect(initAnalytics({ key: 'phc_other_key', client: { capture: vi.fn() } })).toBe(true);
    expect(register).toHaveBeenCalledWith({ game: 'robo_climb' });

    trackEvent('checkpoint_reached', {
      levelId: 'level-1',
      order: 2,
      unused: undefined,
    });

    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith('checkpoint_reached', {
      levelId: 'level-1',
      order: 2,
    });
  });

  it('tracks level_started and level_completed with daily detection', () => {
    const capture = vi.fn();
    initAnalytics({ key: 'phc_test_key', client: { capture } });

    const dailyLevel = { id: 'daily-2026-11-28', name: 'Daily Tower', index: 99 };
    trackLevelStarted(dailyLevel, true, false);
    trackLevelCompleted(dailyLevel, 84.567, 3, true);

    expect(capture).toHaveBeenCalledTimes(2);
    expect(capture).toHaveBeenNthCalledWith(1, 'level_started', {
      levelId: 'daily-2026-11-28',
      levelName: 'Daily Tower',
      levelIndex: 99,
      isDaily: true,
      isRestart: false,
      touchDevice: true,
    });
    expect(capture).toHaveBeenNthCalledWith(2, 'level_completed', {
      levelId: 'daily-2026-11-28',
      levelName: 'Daily Tower',
      levelIndex: 99,
      isDaily: true,
      timeSec: 84.57,
      falls: 3,
      isNewBest: true,
    });
  });
});
