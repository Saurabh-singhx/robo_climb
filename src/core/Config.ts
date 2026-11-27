/**
 * Central configuration for NEON ASCENT.
 * All physics, movement, camera, audio, FX, and performance tunables live here
 * so level validation, unit tests, and runtime stay strictly in sync.
 */
export const CONFIG = {
  sim: {
    fixedDt: 1 / 60,
    maxFrameDt: 0.1,
    fallVoidOffset: -18,
  },
  player: {
    capsuleHalfHeight: 0.45,
    capsuleRadius: 0.36,
    gravity: 28,
    maxFallSpeed: 38,
    terminalSpeedLinesThreshold: 22,
    runSpeed: 8.6,
    groundAccel: 62,
    groundDecel: 54,
    airAccel: 26,
    airDecel: 6,
    iceAccel: 14,
    iceDecel: 3.2,
    jumpSpeed: 12.2,
    jumpCutMultiplier: 0.48,
    coyoteTimeSec: 0.1,
    jumpBufferSec: 0.12,
    dashSpeed: 21,
    dashDurationSec: 0.16,
    dashCooldownSec: 0.15,
    bounceDefaultImpulse: 19.5,
    slopeLimitDeg: 45,
    autostepHeight: 0.28,
    snapToGroundDist: 0.35,
    hardLandSpeed: 16,
    bigFallHeight: 12,
  },
  camera: {
    distance: 7.4,
    minDistance: 2.2,
    heightOffset: 2.1,
    minPitch: -1.15,
    maxPitch: 0.95,
    defaultFov: 68,
    dashFovBoost: 10,
    fallFovBoost: 12,
    mouseSensitivity: 0.0024,
    gamepadSensitivity: 2.4,
    smoothSpeed: 14,
  },
  fx: {
    hitStopLandSec: 0.055,
    hitStopCheckpointSec: 0.048,
    maxParticles: 400,
    maxAfterimages: 8,
    bloomStrength: 0.42,
    bloomRadius: 0.32,
    bloomThreshold: 0.88,
    maxChromaticAberration: 0.0085,
  },
  audio: {
    defaultMaster: 0.8,
    defaultMusic: 0.6,
    defaultSfx: 0.85,
    duckDb: -3.2,
    duckReleaseSec: 0.28,
    pauseLowpassHz: 420,
    openLowpassHz: 18000,
    reverbSeconds: 1.6,
    reverbDecay: 2.6,
  },
  perf: {
    maxPixelRatio: 2,
    ghostSampleHz: 15,
    milestoneIntervalM: 100,
  },
} as const;

export type GameConfig = typeof CONFIG;

/** Surface material types that affect friction and footstep audio. */
export type SurfaceKind = 'metal' | 'glass' | 'ice';

/** Graphics quality presets selectable in settings. */
export type QualityPreset = 'low' | 'medium' | 'high';

/** Touch control visibility modes. */
export type TouchMode = 'auto' | 'on' | 'off';

/** Touch control scale presets. */
export type TouchSize = 'normal' | 'large';

/** Persisted user settings. */
export interface UserSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  mouseSensitivity: number;
  fov: number;
  screenShake: boolean;
  bloom: boolean;
  quality: QualityPreset;
  reduceFlashing: boolean;
  showGhost: boolean;
  touchMode: TouchMode;
  touchSize: TouchSize;
  touchOpacity: number;
  touchSensitivity: number;
}

/** Returns default user settings derived from CONFIG. */
export function createDefaultSettings(): UserSettings {
  return {
    masterVolume: CONFIG.audio.defaultMaster,
    musicVolume: CONFIG.audio.defaultMusic,
    sfxVolume: CONFIG.audio.defaultSfx,
    mouseSensitivity: 1.0,
    fov: CONFIG.camera.defaultFov,
    screenShake: true,
    bloom: true,
    quality: 'high',
    reduceFlashing: false,
    showGhost: true,
    touchMode: 'auto',
    touchSize: 'normal',
    touchOpacity: 0.85,
    touchSensitivity: 1.0,
  };
}
