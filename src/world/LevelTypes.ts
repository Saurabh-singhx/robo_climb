import type { SurfaceKind } from '../core/Config';
import type { Vec3 } from '../core/EventBus';

/** Color palette defining the atmosphere and neon highlights of a level. */
export interface LevelPalette {
  readonly skyBottom: string;
  readonly skyTop: string;
  readonly fogColor: string;
  readonly primary: string;
  readonly accent: string;
  readonly platformBase: string;
}

/** Musical parameters for the level's generative synthwave soundtrack. */
export interface LevelMusicConfig {
  readonly bpm: number;
  readonly rootMidi: number;
  readonly scale: 'minor' | 'dorian' | 'phrygian';
}

/** On-screen tutorial prompt triggered by vertical height (used in Level 1). */
export interface TutorialPrompt {
  readonly minY: number;
  readonly maxY: number;
  readonly text: string;
}

/** Discriminated union of all platform and interactive structure definitions. */
export type PlatformDef =
  | {
      readonly kind: 'static';
      readonly pos: Vec3;
      readonly size: Vec3;
      readonly surface?: Exclude<SurfaceKind, 'ice'>;
    }
  | {
      readonly kind: 'moving';
      readonly from: Vec3;
      readonly to: Vec3;
      readonly size: Vec3;
      readonly speed: number;
      readonly phase?: number;
    }
  | {
      readonly kind: 'crumble';
      readonly pos: Vec3;
      readonly size: Vec3;
      readonly delaySec?: number;
      readonly respawnSec?: number;
    }
  | {
      readonly kind: 'ice';
      readonly pos: Vec3;
      readonly size: Vec3;
    }
  | {
      readonly kind: 'bounce';
      readonly pos: Vec3;
      readonly size: Vec3;
      readonly impulse?: number;
    }
  | {
      readonly kind: 'fake';
      readonly pos: Vec3;
      readonly size: Vec3;
    }
  | {
      readonly kind: 'rotatingBar';
      readonly pos: Vec3;
      readonly length: number;
      readonly radius: number;
      readonly speedRad: number;
    }
  | {
      readonly kind: 'checkpoint';
      readonly pos: Vec3;
      readonly size: Vec3;
      readonly order: number;
      readonly fake?: boolean;
    }
  | {
      readonly kind: 'goal';
      readonly pos: Vec3;
      readonly size: Vec3;
    };

/** Lateral wind volume pushing VOLT horizontally. */
export interface WindZoneDef {
  readonly pos: Vec3;
  readonly size: Vec3;
  readonly force: Vec3;
}

/** Mid-air collectible orb that immediately recharges VOLT's air dash. */
export interface DashOrbDef {
  readonly pos: Vec3;
  readonly respawnSec?: number;
}

/** Pure data schema describing one complete tower level. */
export interface LevelDefinition {
  readonly id: string;
  readonly index: number;
  readonly name: string;
  readonly subtitle: string;
  readonly parTimeSec: number;
  readonly spawn: Vec3;
  readonly palette: LevelPalette;
  readonly music: LevelMusicConfig;
  readonly platforms: readonly PlatformDef[];
  readonly windZones: readonly WindZoneDef[];
  readonly dashOrbs: readonly DashOrbDef[];
  readonly prompts?: readonly TutorialPrompt[];
}
