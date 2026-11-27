import { SeededRandom } from '../core/Random';
import type { LevelMusicConfig } from '../world/LevelTypes';
import type { AudioEngine } from './AudioEngine';
import { midiToHz, Synth } from './Synth';

const SCALES: Record<LevelMusicConfig['scale'], readonly number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10, 12],
  dorian: [0, 2, 3, 5, 7, 9, 10, 12],
  phrygian: [0, 1, 3, 5, 7, 8, 10, 12],
};

/**
 * Seeded generative synthwave soundtrack.
 * Layers fade in cleanly on bar boundaries as VOLT climbs higher:
 * calm intro -> pad -> +arp -> +drums/bass -> +lead.
 */
export class AdaptiveMusic {
  private readonly engine: AudioEngine;
  private readonly synth: Synth;
  private rng = new SeededRandom(42);
  private config: LevelMusicConfig = { bpm: 118, rootMidi: 45, scale: 'minor' };

  private stepIndex = 0;
  private stepAccum = 0;
  private activeLayer = 0;
  private targetLayer = 0;
  private introBarsRemaining = 1;
  private playing = false;

  public constructor(engine: AudioEngine) {
    this.engine = engine;
    this.synth = new Synth(engine);
  }

  /** Configures tempo, scale, and deterministic seed for a new level. */
  public configure(config: LevelMusicConfig, seed: number): void {
    this.config = config;
    this.rng = new SeededRandom(seed);
    this.stepIndex = 0;
    this.stepAccum = 0;
    this.activeLayer = 0;
    this.targetLayer = 0;
    this.introBarsRemaining = 1;
    this.playing = true;
  }

  /** Stops scheduling music notes (e.g. on title or teardown). */
  public stop(): void {
    this.playing = false;
  }

  /**
   * Advances the 16th-note step sequencer and quantizes intensity layer
   * transitions to bar boundaries based on normalized climb height [0, 1].
   */
  public update(dt: number, heightRatio: number): void {
    if (!this.playing || !this.engine.ctx || this.engine.ctx.state !== 'running') return;

    this.targetLayer = heightRatio < 0.2 ? 0 : heightRatio < 0.45 ? 1 : heightRatio < 0.72 ? 2 : 3;

    const sixteenthSec = 60 / this.config.bpm / 4;
    this.stepAccum += dt;
    while (this.stepAccum >= sixteenthSec) {
      this.stepAccum -= sixteenthSec;
      this.triggerStep(this.stepIndex, sixteenthSec);
      this.stepIndex += 1;
    }
  }

  private triggerStep(step: number, stepSec: number): void {
    const stepInBar = step % 16;
    if (stepInBar === 0) {
      if (this.introBarsRemaining > 0) {
        this.introBarsRemaining -= 1;
      } else {
        this.activeLayer = this.targetLayer;
      }
    }

    const scale = SCALES[this.config.scale];
    const bar = Math.floor(step / 16);
    const progression = [0, 5, 3, 4];
    const rootDegree = progression[bar % progression.length] ?? 0;
    const rootOffset = scale[rootDegree % scale.length] ?? 0;

    // Layer 0+: Atmospheric synthwave pad on beat 1 of each bar.
    if (stepInBar === 0) {
      for (const deg of [0, 2, 4]) {
        const semi = (scale[(rootDegree + deg) % scale.length] ?? 0) + 12;
        this.synth.playTone({
          type: 'sawtooth',
          freqStart: midiToHz(this.config.rootMidi + semi),
          duration: stepSec * 15,
          gain: 0.045,
          attack: 0.25,
          filterHz: 950,
          reverb: 0.45,
          bus: 'music',
        });
      }
    }

    if (this.introBarsRemaining > 0) return;

    // Layer 1+: Generative 16th-note arpeggio.
    if (this.activeLayer >= 1 && (stepInBar % 2 === 0 || this.rng.next() > 0.55)) {
      const deg = (rootDegree + this.rng.int(0, 6)) % scale.length;
      const semi = (scale[deg] ?? 0) + 24;
      this.synth.playTone({
        type: 'triangle',
        freqStart: midiToHz(this.config.rootMidi + semi),
        duration: stepSec * 1.4,
        gain: 0.055,
        filterHz: 2400,
        reverb: 0.3,
        bus: 'music',
      });
    }

    // Layer 2+: Driving synthwave drums (kick, hat, clap) + pulsing octave bass.
    if (this.activeLayer >= 2) {
      if (stepInBar % 4 === 0) {
        this.synth.playTone({
          type: 'sine',
          freqStart: 130,
          freqEnd: 42,
          duration: 0.14,
          gain: 0.18,
          bus: 'music',
        });
      }
      if (stepInBar === 4 || stepInBar === 12) {
        this.synth.playNoise({
          duration: 0.11,
          gain: 0.09,
          filterType: 'bandpass',
          freqStart: 1500,
          q: 1.4,
          reverb: 0.25,
        });
      }
      if (stepInBar % 2 === 1) {
        this.synth.playNoise({
          duration: 0.035,
          gain: 0.04,
          filterType: 'highpass',
          freqStart: 6800,
        });
      }
      if (stepInBar % 2 === 0) {
        const oct = stepInBar % 4 === 2 ? 12 : 0;
        this.synth.playTone({
          type: 'sawtooth',
          freqStart: midiToHz(this.config.rootMidi + rootOffset + oct),
          duration: stepSec * 1.6,
          gain: 0.085,
          filterHz: 680,
          bus: 'music',
        });
      }
    }

    // Layer 3: High-altitude heroic lead melody.
    if (this.activeLayer >= 3 && stepInBar % 4 === 0 && this.rng.next() > 0.3) {
      const deg = (rootDegree + this.rng.pick([0, 2, 4, 6, 7])) % scale.length;
      const semi = (scale[deg] ?? 0) + 36;
      this.synth.playTone({
        type: 'square',
        freqStart: midiToHz(this.config.rootMidi + semi),
        duration: stepSec * 3.2,
        gain: 0.048,
        filterHz: 2200,
        reverb: 0.4,
        bus: 'music',
      });
    }
  }
}
