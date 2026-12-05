import type { Language, PitchFrame, Segment, SpeakerProfile, Tone, ToneResult } from '../types';
import { toSemitones } from '../pitch/normalize';
import { MANDARIN_T3_ALT, POINTS, TEMPLATES, resample, templateSemitones } from './templates';

const MIN_COVERAGE = 0.5;
const MIN_CONFIDENCE = 0.15;
const NEUTRAL_MAX_S = 0.25;
const OCTAVE_ST = 9;
/** Cantonese tones that share a shape and differ only in height. */
const SAME_SHAPE: Tone[][] = [[1, 3, 6], [2, 5]];

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function distance(contour: number[], target: number[], heightWeight: number): number {
  const mc = mean(contour), mt = mean(target);
  let shape = 0;
  for (let i = 0; i < contour.length; i++) shape += Math.abs(contour[i] - mc - (target[i] - mt));
  return shape / contour.length + heightWeight * Math.abs(mc - mt);
}

export function classifyTone(
  frames: PitchFrame[], seg: Segment, lang: Language, expected: Tone, profile: SpeakerProfile,
): ToneResult {
  const inSeg = frames.filter((f) => f.t >= seg.start && f.t <= seg.end);
  const expectedChao = TEMPLATES[lang][expected];
  const target = expectedChao ? templateSemitones(expectedChao, profile) : new Array(POINTS).fill(0);

  let st = inSeg.filter((f) => f.hz !== null).map((f) => toSemitones(f.hz as number, profile));
  if (st.length) {
    const med = [...st].sort((a, b) => a - b)[Math.floor(st.length / 2)];
    st = st.filter((x) => Math.abs(x - med) < OCTAVE_ST); // drop octave errors
  }
  const contour = resample(st);
  const unsure = (detected: Tone | null, confidence: number): ToneResult =>
    ({ expected, detected, confidence, status: 'unsure', contour, target });

  if (lang === 'mandarin' && expected === 5) {
    if (seg.end - seg.start > NEUTRAL_MAX_S) return unsure(null, 0);
    return { expected, detected: 5, confidence: 1, status: 'correct', contour, target };
  }
  if (inSeg.length === 0 || st.length / inSeg.length < MIN_COVERAGE) return unsure(null, 0);

  const heightWeight = profile.calibrated ? 1 : 0.25;
  const scores: { tone: Tone; d: number }[] = [];
  for (const [k, chao] of Object.entries(TEMPLATES[lang])) {
    const tone = Number(k) as Tone;
    let d = distance(contour, templateSemitones(chao!, profile), heightWeight);
    if (lang === 'mandarin' && tone === 3) d = Math.min(d, distance(contour, templateSemitones(MANDARIN_T3_ALT, profile), heightWeight));
    scores.push({ tone, d });
  }
  scores.sort((a, b) => a.d - b.d);
  const [best, second] = scores;
  const confidence = second.d === 0 ? 0 : Math.max(0, Math.min(1, (second.d - best.d) / second.d));

  if (confidence < MIN_CONFIDENCE) return unsure(best.tone, confidence);
  if (lang === 'cantonese' && !profile.calibrated && best.tone !== expected
      && SAME_SHAPE.some((g) => g.includes(best.tone) && g.includes(expected))) {
    return unsure(best.tone, confidence); // height can't be judged without calibration
  }
  return { expected, detected: best.tone, confidence, status: best.tone === expected ? 'correct' : 'wrong', contour, target };
}
