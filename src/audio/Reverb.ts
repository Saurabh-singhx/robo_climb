import { SeededRandom } from '../core/Random';

/**
 * Generates a stereo decaying filtered-noise impulse response buffer
 * for procedural convolution reverb with zero external audio assets.
 */
export function createProceduralReverbIR(
  ctx: AudioContext,
  durationSec: number,
  decayPower: number,
  seed = 1337,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const rng = new SeededRandom(seed);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const env = Math.pow(1 - t, decayPower);
      const white = rng.range(-1, 1);
      // Gentle low-pass smoothing that darkens over the tail for lush hall warmth.
      const alpha = 0.28 * (1 - t * 0.65) + 0.04;
      lp += alpha * (white - lp);
      data[i] = lp * env;
    }
  }
  return buffer;
}
