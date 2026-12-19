import { bgClient } from './bgClient';
import type { PlayerProfile } from './types';

/** Converts a Robo Climb levelId (`level01` or `daily-YYYY-MM-DD`) into an API boardKey. */
export function toRoboClimbBoardKey(levelId: string): string {
  if (levelId.startsWith('daily-')) {
    return `daily:${levelId.slice(6)}`;
  }
  return `level:${levelId}`;
}

/**
 * Non-blocking backend synchronization for Robo Climb sessions, leaderboards, and activity.
 * All errors are caught silently so offline or blocked networks never interrupt gameplay.
 */
export class BackendSync {
  private player: PlayerProfile | null = null;
  private activeSessionId: string | null = null;
  private activeLevelId: string | null = null;

  public async ensureSession(): Promise<PlayerProfile | null> {
    if (this.player) return this.player;
    try {
      const res = await bgClient.ensureSession();
      this.player = res.player;
      return this.player;
    } catch {
      return null;
    }
  }

  public getPlayer(): PlayerProfile | null {
    return this.player;
  }

  public setLocalHandle(handle: string): void {
    if (this.player) {
      this.player = { ...this.player, handle };
    }
  }

  public async beginLevelRun(levelId: string): Promise<void> {
    this.activeSessionId = null;
    this.activeLevelId = levelId;
    try {
      const player = await this.ensureSession();
      if (!player) return;
      const res = await bgClient.startRun('robo_climb', levelId);
      if (this.activeLevelId === levelId) {
        this.activeSessionId = res.sessionId;
      }
    } catch {
      // Ignore network errors during gameplay.
    }
  }

  public async finishLevelRun(
    levelId: string,
    timeSec: number,
    falls: number,
  ): Promise<{ isNewPersonalBest: boolean } | null> {
    const sessionId = this.activeSessionId;
    if (!sessionId || this.activeLevelId !== levelId) return null;
    this.activeSessionId = null;

    const scoreMs = Math.max(1500, Math.round(timeSec * 1000));
    try {
      return await bgClient.submitRun({
        sessionId,
        gameId: 'robo_climb',
        boardKey: toRoboClimbBoardKey(levelId),
        scoreValue: scoreMs,
        durationMs: scoreMs,
        extra: { falls },
      });
    } catch {
      return null;
    }
  }

  public trackMilestone(levelId: string, meters: number): void {
    void this.ensureSession().then((p) => {
      if (!p) return;
      void bgClient
        .trackActivity([
          {
            gameId: 'robo_climb',
            eventType: 'milestone',
            mode: levelId,
            scoreValue: meters,
          },
        ])
        .catch(() => {});
    });
  }
}
