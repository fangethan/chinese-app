import type { Language, SpeakerProfile, Tone } from '../types';

/** Tone shapes in Chao digits (1 = lowest, 5 = highest). */
export const TEMPLATES: Record<Language, Partial<Record<Tone, number[]>>> = {
  mandarin: { 1: [5, 5], 2: [3, 5], 3: [2, 1, 1, 4], 4: [5, 1] },
  cantonese: { 1: [5, 5], 2: [2, 5], 3: [3, 3], 4: [2, 1], 5: [2, 3], 6: [2, 2] },
};
/** Mandarin 3rd tone as usually said mid-phrase: low, no final rise. */
export const MANDARIN_T3_ALT = [2, 1, 1];

export const POINTS = 10;

export function resample(values: number[], n = POINTS): number[] {
  if (values.length === 0) return new Array(n).fill(0);
  if (values.length === 1) return new Array(n).fill(values[0]);
  return Array.from({ length: n }, (_, i) => {
    const x = (i / (n - 1)) * (values.length - 1);
    const k = Math.min(Math.floor(x), values.length - 2);
    return values[k] + (values[k + 1] - values[k]) * (x - k);
  });
}

export function templateSemitones(chao: number[], profile: SpeakerProfile): number[] {
  return resample(chao.map((c) => (c - 3) * profile.stPerChao));
}
