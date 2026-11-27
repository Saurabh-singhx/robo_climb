import { CONFIG, type UserSettings } from '../core/Config';
import { createProceduralReverbIR } from './Reverb';

/**
 * Owns the Web Audio API graph:
 * [sfxBus / musicBus / ambienceBus] -> compressor/limiter -> masterGain -> destination
 * with a shared procedural convolution reverb send, music low-pass filter,
 * sidechain-style ducking, and first-gesture unlock.
 */
export class AudioEngine {
  public ctx: AudioContext | null = null;
  public sfxBus: GainNode | null = null;
  public musicBus: GainNode | null = null;
  public ambienceBus: GainNode | null = null;
  public reverbSend: GainNode | null = null;

  private masterGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private masterVol: number = CONFIG.audio.defaultMaster;
  private musicVol: number = CONFIG.audio.defaultMusic;
  private sfxVol: number = CONFIG.audio.defaultSfx;
  private paused = false;

  /** Initializes and resumes AudioContext on the user's first pointer/key gesture. */
  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 8;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.14;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.masterVol;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxVol;
      this.sfxBus.connect(this.compressor);

      this.ambienceBus = ctx.createGain();
      this.ambienceBus.gain.value = this.sfxVol * 0.6;
      this.ambienceBus.connect(this.compressor);

      this.musicFilter = ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = CONFIG.audio.openLowpassHz;
      this.musicFilter.Q.value = 0.8;

      this.musicDuckGain = ctx.createGain();
      this.musicDuckGain.gain.value = 1;

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicVol;
      this.musicBus.connect(this.musicFilter);
      this.musicFilter.connect(this.musicDuckGain);
      this.musicDuckGain.connect(this.compressor);

      // Shared procedural convolution reverb send.
      const convolver = ctx.createConvolver();
      convolver.buffer = createProceduralReverbIR(
        ctx,
        CONFIG.audio.reverbSeconds,
        CONFIG.audio.reverbDecay,
      );
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.28;
      this.reverbSend.connect(convolver);
      convolver.connect(this.compressor);

      this.noiseBuffer = this.createWhiteNoiseBuffer(ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  /** Returns a shared 2-second white noise buffer for synth voices. */
  public getNoiseBuffer(): AudioBuffer | null {
    return this.noiseBuffer;
  }

  /** Applies volume sliders from persisted user settings. */
  public applySettings(settings: UserSettings): void {
    this.masterVol = settings.masterVolume;
    this.musicVol = settings.musicVolume;
    this.sfxVol = settings.sfxVolume;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.setTargetAtTime(this.masterVol, now, 0.03);
    this.musicBus?.gain.setTargetAtTime(this.musicVol, now, 0.03);
    this.sfxBus?.gain.setTargetAtTime(this.sfxVol, now, 0.03);
    this.ambienceBus?.gain.setTargetAtTime(this.sfxVol * 0.6, now, 0.03);
  }

  /** Smoothly closes or opens the music low-pass filter when pausing/unpausing. */
  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.ctx || !this.musicFilter) return;
    const target = paused ? CONFIG.audio.pauseLowpassHz : CONFIG.audio.openLowpassHz;
    this.musicFilter.frequency.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  /** Applies fall-velocity low-pass swoosh to the music bus during long falls. */
  public setFallFilter(fallRatio: number): void {
    if (!this.ctx || !this.musicFilter || this.paused) return;
    const clamped = Math.max(0, Math.min(1, fallRatio));
    const cutoff = CONFIG.audio.openLowpassHz * Math.pow(0.06, clamped);
    this.musicFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.06);
  }

  /** Briefly ducks music bus by ~3 dB on high-impact events (sidechain feel). */
  public duckMusic(db: number = CONFIG.audio.duckDb): void {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    const linear = Math.pow(10, db / 20);
    this.musicDuckGain.gain.cancelScheduledValues(now);
    this.musicDuckGain.gain.setValueAtTime(this.musicDuckGain.gain.value, now);
    this.musicDuckGain.gain.linearRampToValueAtTime(linear, now + 0.015);
    this.musicDuckGain.gain.exponentialRampToValueAtTime(1, now + CONFIG.audio.duckReleaseSec);
  }

  /** Closes the AudioContext on teardown. */
  public dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }
}
