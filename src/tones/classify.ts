import type { Language, PitchFrame, Segment, SpeakerProfile, Tone, ToneResult } from '../types';
import { toSemitones } from '../pitch/normalize';
import { MANDARIN_T3_ALT, POINTS, TEMPLATES, templateSemitones } from './templates';

const MIN_COVERAGE = 0.5;
/** A Mandarin 3rd tone often goes creaky at its low point, so less of it is voiced (see classifyTone). */
const MIN_COVERAGE_CREAKY_THIRD = 0.3;
/** From voicing onset to segment end, at least this much must be voiced (catches whispered/creaky ends). */
const MIN_TAIL_COVERAGE = 0.7;
const MAX_INTERNAL_GAP_S = 0.06;
/** Less voice than this can't show a tone (a neutral one is short anyway). */
const MIN_JUDGED_S = 0.12;
/** Mid-word, how far (semitones) a Mandarin 2nd tone must rise from its lowest point, and a 4th tone fall. */
const MIN_RISE = 2;
const MIN_FALL = 2.5;
/**
 * A neutral tone may move at most this many Chao steps: a light fall after a 3rd tone passes (the app's own Slow
 * 早上好 falls ~2.8), a full stressed 4th-tone fall (5→1) doesn't.
 */
const NEUTRAL_MAX_CHAO_RANGE = 3.5;
const MIN_CONFIDENCE = 0.15;
/** The expected tone passes if its fit is within this fraction of the best tone's (beginners land near, not on). */
const CLOSE_ENOUGH = 0.25;
const OCTAVE_ST = 9;
/** Cantonese level tones: same shape, differ only in height, so they need calibration. */
const CANTONESE_LEVEL: Tone[] = [1, 3, 6];

/** Resample voiced points to POINTS values evenly spaced in time. */
function resampleByTime(pts: { t: number; st: number }[]): number[] {
  if (pts.length === 0) return new Array(POINTS).fill(0);
  if (pts.length === 1) return new Array(POINTS).fill(pts[0].st);
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  let k = 0;
  return Array.from({ length: POINTS }, (_, i) => {
    const t = t0 + ((t1 - t0) * i) / (POINTS - 1);
    while (k < pts.length - 2 && pts[k + 1].t < t) k++;
    const a = pts[k], b = pts[k + 1];
    return b.t === a.t ? a.st : a.st + ((b.st - a.st) * (t - a.t)) / (b.t - a.t);
  });
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function distance(contour: number[], target: number[], heightWeight: number): number {
  const mc = mean(contour), mt = mean(target);
  let shape = 0;
  for (let i = 0; i < contour.length; i++) shape += Math.abs(contour[i] - mc - (target[i] - mt));
  return shape / contour.length + heightWeight * Math.abs(mc - mt);
}

/**
 * Mid-word, a tone starts from wherever the last one ended, so its shape is rarely the textbook one (a native 前 in 空前
 * comes down before it rises). What counts is where it goes: a 2nd tone rises, a 4th tone falls.
 */
function goesTheRightWay(contour: number[], tone: Tone): boolean {
  const end = mean(contour.slice(-2));
  return tone === 2 ? end - Math.min(...contour) >= MIN_RISE : tone === 4 && Math.max(...contour.slice(0, -3)) - end >= MIN_FALL;
}

/** `midWord`: another syllable comes before this one. */
export function classifyTone(
  frames: PitchFrame[], seg: Segment, lang: Language, expected: Tone, profile: SpeakerProfile, midWord = false,
): ToneResult {
  const inSeg = frames.filter((f) => f.t >= seg.start && f.t <= seg.end);
  const expectedChao = TEMPLATES[lang][expected];
  const target = expectedChao ? templateSemitones(expectedChao, profile) : new Array(POINTS).fill(0);

  let voiced = inSeg.filter((f) => f.hz !== null).map((f) => ({ t: f.t, st: toSemitones(f.hz as number, profile) }));
  if (voiced.length) {
    const sorted = voiced.map((v) => v.st).sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    voiced = voiced.filter((v) => Math.abs(v.st - med) < OCTAVE_ST); // drop octave errors
  }
  const contour = resampleByTime(voiced);
  const unsure = (detected: Tone | null, confidence: number): ToneResult =>
    ({ expected, detected, confidence, status: 'unsure', contour, target });

  // Creak at the bottom of a Mandarin 3rd tone is normal, not a bad recording: judge the voiced part.
  const creakyThird = lang === 'mandarin' && expected === 3;
  const minCoverage = creakyThird ? MIN_COVERAGE_CREAKY_THIRD : MIN_COVERAGE;
  if (inSeg.length === 0 || voiced.length / inSeg.length < minCoverage) return unsure(null, 0);
  // voicing must carry through to the end of the syllable, without long holes
  if (!creakyThird) {
    const onsetIdx = inSeg.findIndex((f) => f.hz !== null);
    const tail = inSeg.slice(onsetIdx);
    if (tail.filter((f) => f.hz !== null).length / tail.length < MIN_TAIL_COVERAGE) return unsure(null, 0);
    for (let i = 1; i < voiced.length; i++) {
      if (voiced[i].t - voiced[i - 1].t > MAX_INTERNAL_GAP_S + 0.011) return unsure(null, 0);
    }
  }

  if (lang === 'mandarin' && expected === 5) {
    const range = Math.max(...contour) - Math.min(...contour);
    // No length limit: voicing can't measure it reliably, and the app's own Slow 上 (~0.3 s) failed one.
    if (range > NEUTRAL_MAX_CHAO_RANGE * profile.stPerChao) return unsure(null, 0);
    return { expected, detected: 5, confidence: 1, status: 'correct', contour, target };
  }
  if (lang === 'cantonese' && !profile.calibrated && CANTONESE_LEVEL.includes(expected)) {
    return unsure(null, 0); // level-tone height can't be judged without calibration
  }

  const heightWeight = profile.calibrated && lang === 'cantonese' ? 1 : 0.25;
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

  // Close enough passes: learners are imprecise, so the expected tone wins if it fits nearly as well as the best.
  const exp = scores.find((s) => s.tone === expected)!;
  if (best.tone !== expected
    && (exp.d - best.d <= CLOSE_ENOUGH * exp.d || (midWord && lang === 'mandarin' && goesTheRightWay(contour, expected)))) {
    return { expected, detected: expected, confidence, status: 'correct', contour, target };
  }
  if (best.tone !== expected && seg.end - seg.start < MIN_JUDGED_S) return unsure(best.tone, confidence);
  // A close call that leans away is unsure, never wrong.
  if (confidence < MIN_CONFIDENCE && best.tone !== expected) return unsure(best.tone, confidence);
  if (lang === 'cantonese' && !profile.calibrated && CANTONESE_LEVEL.includes(best.tone)) {
    return unsure(best.tone, confidence); // heard a level tone, but its height can't be judged
  }
  return { expected, detected: best.tone, confidence, status: best.tone === expected ? 'correct' : 'wrong', contour, target };
}

/**
 * Classify every syllable of an attempt. A neutral syllable carries on the pitch of the one before it, and in
 * natural speech that tone's movement runs on into it (native 谢谢 xièxie: 谢 stays high and the fall lands on xie).
 * So in Mandarin, a tone before a neutral syllable that isn't judged correct on its own gets a second look at the
 * shape of the voiced pitch across both syllables; if that matches, both pass.
 */
export function classifyTones(
  frames: PitchFrame[], segs: Segment[], lang: Language, tones: Tone[], profile: SpeakerProfile,
): ToneResult[] {
  const results = segs.map((s, i) => classifyTone(frames, s, lang, tones[i], profile, i > 0));
  if (lang !== 'mandarin') return results;
  const hop = frames.length > 1 ? frames[1].t - frames[0].t : 0.01;
  for (let i = 0; i + 1 < segs.length; i++) {
    if (tones[i + 1] !== 5 || tones[i] === 5 || (results[i].status === 'correct' && results[i + 1].status === 'correct')) continue;
    // Judge the shape of the voiced pitch across both, closing the gap of the unvoiced consonant between them.
    const voiced = frames.filter((f) => f.hz !== null && f.t >= segs[i].start && f.t <= segs[i + 1].end)
      .map((f, k) => ({ t: k * hop, hz: f.hz }));
    const both = classifyTone(voiced, { start: 0, end: voiced.length * hop }, lang, tones[i], profile);
    if (both.status !== 'correct') continue;
    results[i] = both;
    results[i + 1] = { ...results[i + 1], detected: 5, status: 'correct' };
  }
  return results;
}
