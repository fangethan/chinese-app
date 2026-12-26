import type { Language, PitchFrame, Segment, SpeakerProfile, Tone, ToneResult } from '../types';
import { toSemitones } from '../pitch/normalize';
import { MANDARIN_T3_ALT, POINTS, TEMPLATES, templateSemitones } from './templates';

const MIN_COVERAGE = 0.5;
/** A voice often goes creaky when it's low, so less of a tone that goes there is voiced (see classifyTone). */
const MIN_COVERAGE_CREAKY = 0.3;
/** From voicing onset to segment end, at least this much must be voiced (catches whispered/creaky ends). */
const MIN_TAIL_COVERAGE = 0.7;
const MAX_INTERNAL_GAP_S = 0.06;
/** Less voice than this can't show a tone (a neutral one is short anyway). */
const MIN_JUDGED_S = 0.12;
/** How far (semitones) a Mandarin 4th tone must fall (a native 1st tone never falls more than 1.3) and a 2nd tone rise. */
const MIN_FALL = 2.5;
const MIN_RISE = 2;
/** On its own, a 2nd tone must rise this far, and may first drop this far. */
const MIN_RISE_ALONE = 4;
const MAX_DROP_ALONE = 2;
/**
 * A neutral tone may move at most this many Chao steps: a light fall after a 3rd tone passes (the app's own Slow
 * 早上好 falls ~2.8), a full stressed 4th-tone fall (5→1) doesn't.
 */
const NEUTRAL_MAX_CHAO_RANGE = 3.5;
const MIN_CONFIDENCE = 0.15;
/** The expected tone passes if its fit is within this fraction of the best tone's (beginners land near, not on). */
const CLOSE_ENOUGH = 0.25;
/**
 * Once the learner's high and low are known, a Cantonese tone's height counts too. Tones wander in a phrase, so
 * another tone must fit better by this many Chao steps before it's wrong (else 2 in 5 syllables of a natural voice were).
 */
const CANTONESE_HEIGHT = 0.75;
const CLEARLY_OFF = 1.4;
/** How many syllables' worth of trust the calibrated height gets against the height of the phrase itself. */
const CALIBRATED_TRUST = 2;
/** Naturally said, a rising tone goes up at least this far (semitones), and a Mandarin 4th down, 9 in 10 even mid-phrase. */
const MIN_MOVE = 1;
/** Naturally said, a Cantonese 3rd, 4th or 6th tone ends at most this much higher than it starts. */
const CANTONESE_MAX_RISE = 4;
const OCTAVE_ST = 9;
/** Cantonese level tones: same shape, differ only in height, so they need calibration. */
const CANTONESE_LEVEL: Tone[] = [1, 3, 6];
const cantoneseRises = (tone: Tone) => tone === 2 || tone === 5;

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
 * A tone is rarely the textbook shape: mid-word it starts from wherever the last one ended (a native 前 in 空前 comes
 * down before it rises). What counts is where it goes: a 4th tone falls, a 2nd tone rises.
 */
function goesTheRightWay(contour: number[], tone: Tone, midWord: boolean): boolean {
  const end = mean(contour.slice(-2));
  if (tone === 4) return Math.max(...contour.slice(0, -3)) - end >= MIN_FALL;
  if (tone !== 2) return false;
  const low = Math.min(...contour);
  const rise = end - low, drop = mean(contour.slice(0, 2)) - low;
  if (midWord) return rise >= MIN_RISE;
  // A 2nd tone that drops further is already on its way up two thirds in. A 3rd tone stays low until the end.
  const upEarly = contour[Math.round((POINTS * 2) / 3) - 1] - low >= rise / 5;
  return rise >= MIN_RISE_ALONE && (drop <= MAX_DROP_ALONE || (upEarly && drop <= rise / 2));
}

/** Height is a matter of degree, but the way a tone goes isn't: a flat voice says no rising or falling tone. */
function canBe(lang: Language, tone: Tone, contour: number[]): boolean {
  const rises = contour.some((v, i) => v - Math.min(...contour.slice(0, i)) >= MIN_MOVE);
  if (lang === 'mandarin') {
    return tone === 2 ? rises : tone !== 4 || contour.some((v, i) => Math.max(...contour.slice(0, i)) - v >= MIN_MOVE);
  }
  if (cantoneseRises(tone)) return rises;
  // Only a 1st tone may climb, out of a low one (銀包).
  return tone === 1 || mean(contour.slice(-2)) - mean(contour.slice(0, 2)) <= CANTONESE_MAX_RISE;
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

  // Creak at the bottom of a Mandarin 3rd tone, or of a 4th that has fallen, is normal, not a bad recording: judge the
  // voiced part.
  const creaky = lang === 'mandarin' && (expected === 3 || (expected === 4 && goesTheRightWay(contour, 4, midWord)));
  const minCoverage = creaky ? MIN_COVERAGE_CREAKY : MIN_COVERAGE;
  if (inSeg.length === 0 || voiced.length / inSeg.length < minCoverage) return unsure(null, 0);
  // voicing must carry through to the end of the syllable, without long holes
  if (!creaky) {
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

  const byHeight = lang === 'cantonese' && profile.calibrated;
  const heightWeight = byHeight ? CANTONESE_HEIGHT : 0.25;
  const scores: { tone: Tone; d: number }[] = [];
  for (const [k, chao] of Object.entries(TEMPLATES[lang])) {
    const tone = Number(k) as Tone;
    if (!canBe(lang, tone, contour)) continue;
    let d = distance(contour, templateSemitones(chao!, profile), heightWeight);
    if (lang === 'mandarin' && tone === 3) d = Math.min(d, distance(contour, templateSemitones(MANDARIN_T3_ALT, profile), heightWeight));
    scores.push({ tone, d });
  }
  scores.sort((a, b) => a.d - b.d);
  const [best, second] = scores;
  const confidence = second.d === 0 ? 0 : Math.max(0, Math.min(1, (second.d - best.d) / second.d));

  // Close enough passes: learners are imprecise, so the expected tone wins if it fits nearly as well as the best.
  const exp = scores.find((s) => s.tone === expected);
  let closeEnough = exp !== undefined && exp.d - best.d <= (byHeight ? CLEARLY_OFF * profile.stPerChao : CLOSE_ENOUGH * exp.d);
  if (exp && lang === 'cantonese' && !profile.calibrated) {
    // How high it was can't be judged without calibration, only whether it rose.
    closeEnough ||= cantoneseRises(best.tone) === cantoneseRises(expected);
    if (CANTONESE_LEVEL.includes(expected)) return unsure(closeEnough ? expected : null, 0);
  }
  if (best.tone !== expected
    && (closeEnough || (lang === 'mandarin' && goesTheRightWay(contour, expected, midWord)))) {
    return { expected, detected: expected, confidence, status: 'correct', contour, target };
  }
  if (best.tone !== expected) {
    const tooShort = seg.end - seg.start < MIN_JUDGED_S;
    // A close call that leans away is unsure, never wrong.
    if (tooShort || (exp && confidence < MIN_CONFIDENCE)) return unsure(best.tone, confidence);
  }
  if (lang === 'cantonese' && !profile.calibrated && CANTONESE_LEVEL.includes(best.tone)) {
    // Heard a level tone, but which one can't be judged.
    return exp ? unsure(best.tone, confidence) : { expected, detected: null, confidence, status: 'wrong', contour, target };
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
  if (lang === 'cantonese' && profile.calibrated) {
    // Nobody speaks just as high as when they calibrated, so a tone is judged at the height of the rest of the phrase.
    const off = results.map((r) => (r.contour.some(Boolean) ? mean(r.contour) - mean(r.target) : 0));
    const all = off.reduce((a, b) => a + b, 0);
    return segs.map((s, i) => {
      const shift = (all - off[i]) / (segs.length - 1 + CALIBRATED_TRUST);
      return classifyTone(frames, s, lang, tones[i], { ...profile, centerHz: profile.centerHz * 2 ** (shift / 12) });
    });
  }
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
