import type { AudioEngine } from './AudioEngine';

/** Converts a MIDI note number to frequency in Hz (A4 = 69 = 440Hz). */
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Options for triggering a synthesized pitched oscillator tone. */
export interface ToneOptions {
  type: OscillatorType;
  freqStart: number;
  freqEnd?: number;
  duration: number;
  gain: number;
  attack?: number;
  pan?: number;
  reverb?: number;
  filterHz?: number;
  delaySec?: number;
  bus?: 'sfx' | 'music';
}

/** Options for triggering a filtered noise burst. */
export interface NoiseOptions {
  duration: number;
  gain: number;
  filterType: BiquadFilterType;
  freqStart: number;
  freqEnd?: number;
  q?: number;
  attack?: number;
  pan?: number;
  reverb?: number;
  delaySec?: number;
}

/**
 * Low-level procedural synthesizer voices (oscillator, FM, filtered noise)
 * with clean node disconnection after envelope completion.
 */
export class Synth {
  private readonly engine: AudioEngine;

  public constructor(engine: AudioEngine) {
    this.engine = engine;
  }

  /** Plays a shaped oscillator tone routed through optional filter, panner, and reverb send. */
  public playTone(opts: ToneOptions): void {
    const ctx = this.engine.ctx;
    const dest = opts.bus === 'music' ? this.engine.musicBus : this.engine.sfxBus;
    if (!ctx || !dest) return;

    const start = ctx.currentTime + (opts.delaySec ?? 0);
    const attack = opts.attack ?? 0.006;
    const end = start + Math.max(0.02, opts.duration);

    const osc = ctx.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), start);
    if (opts.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), end);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(Math.max(0.001, opts.gain), start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    let tail: AudioNode = osc;
    if (opts.filterHz !== undefined) {
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(opts.filterHz, start);
      tail.connect(filt);
      tail = filt;
    }
    tail.connect(env);

    let out: AudioNode = env;
    if (opts.pan !== undefined && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, opts.pan)), start);
      out.connect(panner);
      out = panner;
    }
    out.connect(dest);

    if (opts.reverb && opts.reverb > 0 && this.engine.reverbSend) {
      const send = ctx.createGain();
      send.gain.value = opts.reverb;
      out.connect(send);
      send.connect(this.engine.reverbSend);
    }

    osc.start(start);
    osc.stop(end + 0.02);
  }

  /** Plays an FM-synthesized tone (used for springy bounce pads and metallic chimes). */
  public playFm(
    carrierHz: number,
    modHz: number,
    modIndex: number,
    duration: number,
    gain: number,
    endCarrierHz?: number,
  ): void {
    const ctx = this.engine.ctx;
    const dest = this.engine.sfxBus;
    if (!ctx || !dest) return;

    const start = ctx.currentTime;
    const end = start + duration;
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const env = ctx.createGain();

    carrier.frequency.setValueAtTime(carrierHz, start);
    if (endCarrierHz !== undefined) {
      carrier.frequency.exponentialRampToValueAtTime(Math.max(20, endCarrierHz), end);
    }
    mod.frequency.setValueAtTime(modHz, start);
    modGain.gain.setValueAtTime(modIndex, start);
    modGain.gain.exponentialRampToValueAtTime(1, end);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(dest);

    carrier.start(start);
    mod.start(start);
    carrier.stop(end + 0.02);
    mod.stop(end + 0.02);
  }

  /** Plays a filtered white-noise burst for impacts, footsteps, whooshes, and crumbles. */
  public playNoise(opts: NoiseOptions): void {
    const ctx = this.engine.ctx;
    const dest = this.engine.sfxBus;
    const buffer = this.engine.getNoiseBuffer();
    if (!ctx || !dest || !buffer) return;

    const start = ctx.currentTime + (opts.delaySec ?? 0);
    const attack = opts.attack ?? 0.004;
    const end = start + Math.max(0.02, opts.duration);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filt = ctx.createBiquadFilter();
    filt.type = opts.filterType;
    filt.frequency.setValueAtTime(Math.max(40, opts.freqStart), start);
    if (opts.freqEnd !== undefined) {
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), end);
    }
    if (opts.q !== undefined) filt.Q.value = opts.q;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(Math.max(0.001, opts.gain), start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    src.connect(filt);
    filt.connect(env);

    let out: AudioNode = env;
    if (opts.pan !== undefined && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, opts.pan)), start);
      out.connect(panner);
      out = panner;
    }
    out.connect(dest);

    if (opts.reverb && opts.reverb > 0 && this.engine.reverbSend) {
      const send = ctx.createGain();
      send.gain.value = opts.reverb;
      out.connect(send);
      send.connect(this.engine.reverbSend);
    }

    src.start(start, Math.random() * 1.2);
    src.stop(end + 0.02);
  }
}
