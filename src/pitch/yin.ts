import type { PitchFrame } from '../types';

export interface PitchOptions { frameMs?: number; hopMs?: number; minHz?: number; maxHz?: number; threshold?: number }

/** Voicing with gaps no longer than this many frames is one stretch of voice. */
const JOIN_FRAMES = 3;

/**
 * A rough or strained voice is often read an octave off for a few frames (almost half of a native speaker's words). A
 * voice can't leap like that within a stretch, so a frame most of an octave from the one before it moves to the octave
 * nearest it, and the stretch stays in the octave most of it was read in.
 */
function joinOctaves(frames: PitchFrame[]): PitchFrame[] {
  const shift = frames.map(() => 0);
  let stretch: number[] = [];
  const settle = () => {
    const times = (octave: number) => stretch.filter((i) => shift[i] === octave).length;
    const usual = stretch.map((i) => shift[i]).reduce((a, b) => (times(b) > times(a) ? b : a), 0);
    for (const i of stretch) shift[i] -= usual;
    stretch = [];
  };
  frames.forEach((f, i) => {
    if (f.hz === null) return;
    const before = stretch.at(-1);
    if (before === undefined || i - before > JOIN_FRAMES) settle();
    else {
      const octavesOff = shift[before] + Math.log2(frames[before].hz! / f.hz);
      shift[i] = Math.abs(octavesOff) < 0.75 ? 0 : Math.round(octavesOff);
    }
    stretch.push(i);
  });
  settle();
  return frames.map((f, i) => (f.hz === null ? f : { ...f, hz: f.hz * 2 ** shift[i] }));
}

/** The pitch is in the low part of a voice. The bright part of a vowel (the "ee" in 叫) can be too rough to show it. */
const SMOOTH_S = 0.00125;

function lowPart(samples: Float32Array, sampleRate: number): Float32Array {
  const width = Math.round(SMOOTH_S * sampleRate);
  let sum = 0;
  return samples.map((x, i) => {
    sum += x - (samples[i - width] ?? 0);
    return sum / width;
  });
}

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
  const starts: number[] = [];
  for (let start = 0; start + frame <= samples.length; start += hop) starts.push(start);
  const loudness = starts.map((s) => Math.sqrt(samples.subarray(s, s + frame).reduce((sum, x) => sum + x * x, 0) / frame));
  // The faint sound left after a word isn't voice. A soft voice is: what counts is how loud this recording gets.
  const quiet = Math.max(0.003, 0.1 * Math.max(...loudness));
  const low = lowPart(samples, sampleRate);

  for (const [n, start] of starts.entries()) {
    const t = (start + frame / 2) / sampleRate;
    if (loudness[n] < quiet) { frames.push({ t, hz: null }); continue; }

    // difference function
    for (let tau = 1; tau <= tauMax; tau++) {
      let sum = 0;
      for (let i = 0; i < W; i++) {
        const diff = low[start + i] - low[start + i + tau];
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
  return joinOctaves(frames);
}
