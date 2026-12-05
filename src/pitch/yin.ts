import type { PitchFrame } from '../types';

export interface PitchOptions { frameMs?: number; hopMs?: number; minHz?: number; maxHz?: number; threshold?: number }

/** YIN pitch tracker (de Cheveigné & Kawahara 2002). Returns one frame per hop. */
export function trackPitch(samples: Float32Array, sampleRate: number, opts: PitchOptions = {}): PitchFrame[] {
  const { frameMs = 40, hopMs = 10, minHz = 70, maxHz = 500, threshold = 0.15 } = opts;
  const frame = Math.round((frameMs / 1000) * sampleRate);
  const hop = Math.round((hopMs / 1000) * sampleRate);
  const tauMin = Math.max(2, Math.floor(sampleRate / maxHz));
  const tauMax = Math.min(frame - 2, Math.ceil(sampleRate / minHz));
  const W = frame - tauMax;
  const d = new Float32Array(tauMax + 1);
  const frames: PitchFrame[] = [];

  for (let start = 0; start + frame <= samples.length; start += hop) {
    const t = (start + frame / 2) / sampleRate;
    let energy = 0;
    for (let i = 0; i < frame; i++) energy += samples[start + i] * samples[start + i];
    if (Math.sqrt(energy / frame) < 0.01) { frames.push({ t, hz: null }); continue; }

    // difference function
    for (let tau = 1; tau <= tauMax; tau++) {
      let sum = 0;
      for (let i = 0; i < W; i++) {
        const diff = samples[start + i] - samples[start + i + tau];
        sum += diff * diff;
      }
      d[tau] = sum;
    }
    // cumulative mean normalised difference
    d[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      running += d[tau];
      d[tau] = running === 0 ? 1 : (d[tau] * tau) / running;
    }
    // absolute threshold: first dip below threshold, then walk to its local minimum
    let best = -1;
    for (let tau = tauMin; tau <= tauMax; tau++) {
      if (d[tau] < threshold) {
        while (tau + 1 <= tauMax && d[tau + 1] < d[tau]) tau++;
        best = tau;
        break;
      }
    }
    if (best < 0) {
      let minTau = tauMin;
      for (let tau = tauMin; tau <= tauMax; tau++) if (d[tau] < d[minTau]) minTau = tau;
      if (d[minTau] < 0.3) best = minTau;
    }
    if (best < 0) { frames.push({ t, hz: null }); continue; }
    // parabolic interpolation
    let refined = best;
    if (best > 1 && best < tauMax) {
      const a = d[best - 1], b = d[best], c = d[best + 1];
      const denom = a - 2 * b + c;
      if (denom !== 0) refined = best + (a - c) / (2 * denom);
    }
    frames.push({ t, hz: sampleRate / refined });
  }
  return frames;
}
