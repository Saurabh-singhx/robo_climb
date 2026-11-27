import type { SurfaceKind } from '../core/Config';
import { SeededRandom } from '../core/Random';
import type { AudioEngine } from './AudioEngine';
import { midiToHz, Synth } from './Synth';

const VARIATION_FACTORS = [0.955, 0.975, 0.992, 1.01, 1.028, 1.045] as const;

/**
 * Procedural SFX recipe bank.
 * Every recipe applies 3–5% pitch variation, slight gain/timing jitter,
 * and avoids repeating the same variation index twice in a row.
 */
export class SfxBank {
  private readonly engine: AudioEngine;
  private readonly synth: Synth;
  private readonly rng = new SeededRandom(9001);
  private readonly lastVariant = new Map<string, number>();

  private fallNoiseSrc: AudioBufferSourceNode | null = null;
  private fallFilter: BiquadFilterNode | null = null;
  private fallGain: GainNode | null = null;

  private windNoiseSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windPan: StereoPannerNode | null = null;

  private musicRootMidi = 45;

  public constructor(engine: AudioEngine) {
    this.engine = engine;
    this.synth = new Synth(engine);
  }

  /** Syncs tonal SFX (checkpoints, milestones) with the active level's musical key. */
  public setMusicKey(rootMidi: number): void {
    this.musicRootMidi = rootMidi;
  }

  /** Per-surface footstep (metal tick, glass chime-tap, ice squeak) with alternating stereo pan. */
  public playFootstep(surface: SurfaceKind, leftFoot: boolean): void {
    const v = this.vary('footstep');
    const pan = leftFoot ? -0.22 : 0.22;
    if (surface === 'metal') {
      this.synth.playTone({
        type: 'triangle',
        freqStart: 320 * v.pitch,
        freqEnd: 110,
        duration: 0.045,
        gain: 0.12 * v.gain,
        pan,
        delaySec: v.delay,
      });
      this.synth.playNoise({
        duration: 0.035,
        gain: 0.08 * v.gain,
        filterType: 'bandpass',
        freqStart: 2800 * v.pitch,
        q: 3,
        pan,
        delaySec: v.delay,
      });
    } else if (surface === 'glass') {
      this.synth.playTone({
        type: 'sine',
        freqStart: 1380 * v.pitch,
        freqEnd: 920 * v.pitch,
        duration: 0.06,
        gain: 0.08 * v.gain,
        pan,
        reverb: 0.2,
        delaySec: v.delay,
      });
      this.synth.playNoise({
        duration: 0.025,
        gain: 0.06 * v.gain,
        filterType: 'highpass',
        freqStart: 4200,
        pan,
        delaySec: v.delay,
      });
    } else {
      this.synth.playTone({
        type: 'sine',
        freqStart: 2100 * v.pitch,
        freqEnd: 2650 * v.pitch,
        duration: 0.07,
        gain: 0.06 * v.gain,
        pan,
        delaySec: v.delay,
      });
      this.synth.playNoise({
        duration: 0.08,
        gain: 0.07 * v.gain,
        filterType: 'bandpass',
        freqStart: 3400 * v.pitch,
        q: 2,
        pan,
        delaySec: v.delay,
      });
    }
  }

  /** Rising "bwip" sweep with tiny air puff; rises in pitch on consecutive jumps. */
  public playJump(consecutiveAirJumps: number): void {
    const v = this.vary('jump');
    const boost = 1 + Math.min(4, consecutiveAirJumps) * 0.07;
    this.synth.playTone({
      type: 'sine',
      freqStart: 210 * v.pitch * boost,
      freqEnd: 540 * v.pitch * boost,
      duration: 0.13,
      gain: 0.2 * v.gain,
      reverb: 0.15,
    });
    this.synth.playNoise({
      duration: 0.06,
      gain: 0.09 * v.gain,
      filterType: 'bandpass',
      freqStart: 1600 * v.pitch,
      freqEnd: 2600,
    });
  }

  /** Continuous-intensity landing (click transient + sub-bass thump + glassy crack + dust). */
  public playLand(impactSpeed: number): void {
    const v = this.vary('land');
    const intensity = Math.max(0.15, Math.min(1, impactSpeed / 26));
    // Transient click
    this.synth.playTone({
      type: 'triangle',
      freqStart: 920 * v.pitch,
      freqEnd: 180,
      duration: 0.03,
      gain: 0.14 * intensity * v.gain,
    });
    // Sub-bass body thump
    this.synth.playTone({
      type: 'sine',
      freqStart: (115 + 40 * intensity) * v.pitch,
      freqEnd: 38,
      duration: 0.14 + 0.14 * intensity,
      gain: (0.18 + 0.28 * intensity) * v.gain,
      reverb: 0.2 * intensity,
    });
    // Dust noise tail
    this.synth.playNoise({
      duration: 0.09 + 0.18 * intensity,
      gain: 0.16 * intensity * v.gain,
      filterType: 'lowpass',
      freqStart: 1200 + 2400 * intensity,
      freqEnd: 260,
    });
    if (intensity > 0.55) {
      // Glassy crack layer + music ducking on heavy impact
      this.synth.playTone({
        type: 'sawtooth',
        freqStart: 1950 * v.pitch,
        freqEnd: 620,
        duration: 0.09,
        gain: 0.11 * intensity,
        reverb: 0.35,
      });
      this.engine.duckMusic();
    }
  }

  /** Filtered noise whoosh with pitch sweep plus electric zap. */
  public playDash(): void {
    const v = this.vary('dash');
    this.synth.playNoise({
      duration: 0.18,
      gain: 0.22 * v.gain,
      filterType: 'bandpass',
      freqStart: 600,
      freqEnd: 3600,
      q: 1.6,
      reverb: 0.25,
    });
    this.synth.playTone({
      type: 'sawtooth',
      freqStart: 880 * v.pitch,
      freqEnd: 240 * v.pitch,
      duration: 0.14,
      gain: 0.16 * v.gain,
      filterHz: 3200,
      reverb: 0.2,
    });
  }

  /** Bright arpeggio blip with shimmer on DashOrb pickup. */
  public playOrbCollect(): void {
    const v = this.vary('orb');
    const notes = [0, 4, 7, 12];
    notes.forEach((semi, idx) => {
      this.synth.playTone({
        type: 'triangle',
        freqStart: midiToHz(this.musicRootMidi + 24 + semi) * v.pitch,
        duration: 0.16,
        gain: 0.13 * v.gain,
        delaySec: idx * 0.042,
        reverb: 0.4,
      });
    });
  }

  /** Springy FM "boing" scaled by bounce impulse. */
  public playBounce(impulse: number): void {
    const v = this.vary('bounce');
    const base = (160 + impulse * 4) * v.pitch;
    this.synth.playFm(base, base * 1.5, 220, 0.34, 0.24 * v.gain, base * 2.4);
  }

  /** Building rumble when stepping on a crumbling platform. */
  public playCrumbleStart(): void {
    const v = this.vary('crumbleStart');
    this.synth.playNoise({
      duration: 0.45,
      gain: 0.14 * v.gain,
      filterType: 'lowpass',
      freqStart: 180,
      freqEnd: 520,
      attack: 0.08,
    });
  }

  /** Crackling break when a crumbling platform shatters. */
  public playCrumbleBreak(): void {
    const v = this.vary('crumbleBreak');
    this.synth.playNoise({
      duration: 0.24,
      gain: 0.22 * v.gain,
      filterType: 'bandpass',
      freqStart: 1400 * v.pitch,
      freqEnd: 320,
      q: 1.2,
      reverb: 0.3,
    });
    this.synth.playTone({
      type: 'square',
      freqStart: 190 * v.pitch,
      freqEnd: 55,
      duration: 0.16,
      gain: 0.14 * v.gain,
    });
  }

  /** Comedic descending "bloop" when a fake platform or fake checkpoint is revealed. */
  public playFakeReveal(): void {
    const v = this.vary('fake');
    this.synth.playTone({
      type: 'sine',
      freqStart: 620 * v.pitch,
      freqEnd: 170 * v.pitch,
      duration: 0.22,
      gain: 0.22 * v.gain,
      reverb: 0.25,
    });
    this.synth.playTone({
      type: 'triangle',
      freqStart: 310 * v.pitch,
      freqEnd: 95,
      duration: 0.24,
      gain: 0.12 * v.gain,
      delaySec: 0.06,
    });
  }

  /** Warm major-chord chime in current level key with reverb tail + music duck. */
  public playCheckpoint(): void {
    const v = this.vary('checkpoint');
    const chord = [0, 4, 7, 11, 12];
    chord.forEach((semi, idx) => {
      this.synth.playTone({
        type: 'triangle',
        freqStart: midiToHz(this.musicRootMidi + 12 + semi) * v.pitch,
        duration: 0.7,
        gain: 0.13 * v.gain,
        delaySec: idx * 0.055,
        reverb: 0.55,
      });
    });
    this.engine.duckMusic();
  }

  /** Triumphant 5-note summit fanfare with rising pad swell. */
  public playLevelComplete(): void {
    const motif = [0, 4, 7, 11, 16];
    motif.forEach((semi, idx) => {
      this.synth.playTone({
        type: 'sawtooth',
        freqStart: midiToHz(this.musicRootMidi + 12 + semi),
        duration: idx === 4 ? 1.4 : 0.26,
        gain: 0.14,
        filterHz: 2600,
        delaySec: idx * 0.12,
        reverb: 0.6,
      });
    });
    this.engine.duckMusic(-4);
  }

  /** Power-down slide on death. */
  public playDeath(): void {
    this.synth.playTone({
      type: 'sawtooth',
      freqStart: 420,
      freqEnd: 52,
      duration: 0.48,
      gain: 0.22,
      filterHz: 1400,
      reverb: 0.35,
    });
    this.synth.playNoise({
      duration: 0.32,
      gain: 0.16,
      filterType: 'bandpass',
      freqStart: 900,
      freqEnd: 180,
    });
    this.engine.duckMusic();
  }

  /** Reverse-cymbal rewind suck on respawn. */
  public playRespawn(): void {
    this.synth.playNoise({
      duration: 0.34,
      gain: 0.18,
      filterType: 'highpass',
      freqStart: 600,
      freqEnd: 4200,
      attack: 0.28,
      reverb: 0.4,
    });
    this.synth.playTone({
      type: 'sine',
      freqStart: 160,
      freqEnd: 640,
      duration: 0.26,
      gain: 0.14,
      attack: 0.12,
      reverb: 0.3,
    });
  }

  /** Rising "ding" ladder every 100m height milestone. */
  public playMilestone(): void {
    const notes = [0, 7, 12, 19];
    notes.forEach((semi, idx) => {
      this.synth.playTone({
        type: 'sine',
        freqStart: midiToHz(this.musicRootMidi + 24 + semi),
        duration: 0.45,
        gain: 0.14,
        delaySec: idx * 0.08,
        reverb: 0.5,
      });
    });
  }

  /** UI hover tick, button click, pause filter sweep, and toast pop. */
  public playUi(kind: 'hover' | 'click' | 'pauseIn' | 'pauseOut' | 'toast'): void {
    const v = this.vary(`ui:${kind}`);
    if (kind === 'hover') {
      this.synth.playTone({ type: 'sine', freqStart: 980 * v.pitch, duration: 0.025, gain: 0.05 });
    } else if (kind === 'click') {
      this.synth.playTone({
        type: 'triangle',
        freqStart: 520 * v.pitch,
        freqEnd: 880 * v.pitch,
        duration: 0.055,
        gain: 0.11,
      });
    } else if (kind === 'pauseIn') {
      this.synth.playTone({
        type: 'sine',
        freqStart: 640,
        freqEnd: 240,
        duration: 0.16,
        gain: 0.1,
      });
    } else if (kind === 'pauseOut') {
      this.synth.playTone({
        type: 'sine',
        freqStart: 240,
        freqEnd: 640,
        duration: 0.16,
        gain: 0.1,
      });
    } else {
      this.synth.playTone({
        type: 'triangle',
        freqStart: 720 * v.pitch,
        freqEnd: 1080 * v.pitch,
        duration: 0.08,
        gain: 0.08,
        reverb: 0.2,
      });
    }
  }

  /** Updates continuous falling wind whoosh and proximity-based wind-zone ambience. */
  public updateContinuous(fallSpeed: number, windProx: number, windPan: number): void {
    const ctx = this.engine.ctx;
    const bus = this.engine.ambienceBus;
    const buf = this.engine.getNoiseBuffer();
    if (!ctx || !bus || !buf) return;

    if (!this.fallNoiseSrc) {
      this.fallNoiseSrc = ctx.createBufferSource();
      this.fallNoiseSrc.buffer = buf;
      this.fallNoiseSrc.loop = true;
      this.fallFilter = ctx.createBiquadFilter();
      this.fallFilter.type = 'bandpass';
      this.fallFilter.Q.value = 1.4;
      this.fallGain = ctx.createGain();
      this.fallGain.gain.value = 0;
      this.fallNoiseSrc.connect(this.fallFilter);
      this.fallFilter.connect(this.fallGain);
      this.fallGain.connect(bus);
      this.fallNoiseSrc.start();

      this.windNoiseSrc = ctx.createBufferSource();
      this.windNoiseSrc.buffer = buf;
      this.windNoiseSrc.loop = true;
      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 520;
      this.windFilter.Q.value = 2.2;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      this.windNoiseSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      if (ctx.createStereoPanner) {
        this.windPan = ctx.createStereoPanner();
        this.windGain.connect(this.windPan);
        this.windPan.connect(bus);
      } else {
        this.windGain.connect(bus);
      }
      this.windNoiseSrc.start();
    }

    const now = ctx.currentTime;
    const fallRatio = Math.max(0, Math.min(1, (fallSpeed - 8) / 26));
    this.fallGain?.gain.setTargetAtTime(fallRatio * 0.28, now, 0.05);
    this.fallFilter?.frequency.setTargetAtTime(280 + fallRatio * 1850, now, 0.05);

    this.windGain?.gain.setTargetAtTime(windProx * 0.22, now, 0.08);
    this.windFilter?.frequency.setTargetAtTime(340 + windProx * 620, now, 0.08);
    this.windPan?.pan.setTargetAtTime(windPan, now, 0.08);
  }

  private vary(key: string): { pitch: number; gain: number; delay: number } {
    const prev = this.lastVariant.get(key) ?? -1;
    const picked = this.rng.pickNoRepeat(VARIATION_FACTORS, prev);
    this.lastVariant.set(key, picked.index);
    return {
      pitch: picked.item,
      gain: this.rng.range(0.92, 1.06),
      delay: this.rng.range(0, 0.008),
    };
  }
}
