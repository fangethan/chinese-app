import { classifyTone } from '../../src/tones/classify';
import { TEMPLATES } from '../../src/tones/templates';
import { toSemitones, profileFromCalibration, profileFromContour } from '../../src/pitch/normalize';
import type { PitchFrame, SpeakerProfile, Tone, Language } from '../../src/types';

const base: SpeakerProfile = { centerHz: 200, stPerChao: 2.5, calibrated: true };

/** 30 frames (300 ms) following a Chao contour, optional jitter in semitones. */
function chaoFrames(chao: number[], p: SpeakerProfile, jitter = 0, voicedRatio = 1): PitchFrame[] {
  const n = 30;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return Array.from({ length: n }, (_, i) => {
    const x = (i / (n - 1)) * (chao.length - 1);
    const k = Math.min(Math.floor(x), chao.length - 2);
    const c = chao.length === 1 ? chao[0] : chao[k] + (chao[k + 1] - chao[k]) * (x - k);
    const st = (c - 3) * p.stPerChao + jitter * rnd();
    const voiced = i / n < voicedRatio;
    return { t: i * 0.01 + 0.005, hz: voiced ? p.centerHz * 2 ** (st / 12) : null };
  });
}
const seg = { start: 0, end: 0.3 };

describe.each<[Language, Tone[]]>([
  ['mandarin', [1, 2, 3, 4]],
  ['cantonese', [1, 2, 3, 4, 5, 6]],
])('%s templates classify as themselves', (lang, tones) => {
  test.each(tones)('tone %d', (tone) => {
    const r = classifyTone(chaoFrames(TEMPLATES[lang][tone]!, base), seg, lang, tone, base);
    expect(r.detected).toBe(tone);
    expect(r.status).toBe('correct');
    expect(r.contour).toHaveLength(10);
    expect(r.target).toHaveLength(10);
  });
});

test('Mandarin: rising said when 3rd expected -> wrong, detected 2', () => {
  const r = classifyTone(chaoFrames([3, 5], base), seg, 'mandarin', 3, base);
  expect(r).toMatchObject({ status: 'wrong', detected: 2, expected: 3 });
});

test('Mandarin short 3rd (low, no rise) still counts as 3', () => {
  const r = classifyTone(chaoFrames([2, 1, 1], base), seg, 'mandarin', 3, base);
  expect(r.detected).toBe(3);
});

test('Mandarin shape works uncalibrated on a single syllable', () => {
  for (const tone of [1, 2, 4] as Tone[]) {
    const f = chaoFrames(TEMPLATES.mandarin[tone]!, base);
    const p = profileFromContour(f);
    expect(classifyTone(f, seg, 'mandarin', tone, p).detected).toBe(tone);
  }
});

test('Cantonese 33 vs 22 distinguished when calibrated', () => {
  expect(classifyTone(chaoFrames([3, 3], base), seg, 'cantonese', 6, base)).toMatchObject({ status: 'wrong', detected: 3 });
  expect(classifyTone(chaoFrames([2, 2], base), seg, 'cantonese', 6, base).status).toBe('correct');
});

test('Cantonese level tones uncalibrated -> unsure, never wrong', () => {
  const p: SpeakerProfile = { ...base, calibrated: false };
  expect(classifyTone(chaoFrames([3, 3], base), seg, 'cantonese', 6, p).status).toBe('unsure');
});

test('mostly unvoiced -> unsure', () => {
  const r = classifyTone(chaoFrames([5, 5], base, 0, 0.3), seg, 'mandarin', 1, base);
  expect(r.status).toBe('unsure');
});

test('jitter of ±1.5 st keeps T1 and T4 correct', () => {
  expect(classifyTone(chaoFrames([5, 5], base, 1.5), seg, 'mandarin', 1, base).status).toBe('correct');
  expect(classifyTone(chaoFrames([5, 1], base, 1.5), seg, 'mandarin', 4, base).status).toBe('correct');
});

test('octave error frames are ignored', () => {
  const f = chaoFrames([5, 5], base);
  f[10] = { ...f[10], hz: (f[10].hz as number) / 2 };
  f[11] = { ...f[11], hz: (f[11].hz as number) * 2 };
  expect(classifyTone(f, seg, 'mandarin', 1, base).status).toBe('correct');
});

test('neutral tone: correct however long it lasts, and with a light fall', () => {
  expect(classifyTone(chaoFrames([3, 2], base), { start: 0, end: 0.15 }, 'mandarin', 5, base))
    .toMatchObject({ status: 'correct', detected: 5 });
  // The app's own Slow 早上好: 上 is held ~0.3 s and falls ~7 semitones. It must pass, not ask to try again.
  expect(classifyTone(chaoFrames([5, 2], base), seg, 'mandarin', 5, base)).toMatchObject({ status: 'correct', detected: 5 });
});

test('normalisation helpers', () => {
  expect(toSemitones(400, base)).toBeCloseTo(12);
  const p = profileFromCalibration(300, 150);
  expect(p.centerHz).toBeCloseTo(Math.sqrt(300 * 150));
  expect(p.stPerChao).toBeCloseTo(3);
  expect(p.calibrated).toBe(true);
});

describe('fewer "try again"s', () => {
  test('a close call that leans to the expected tone counts as correct, not unsure', () => {
    const r = classifyTone(chaoFrames([3.95, 5], base), seg, 'mandarin', 2, base);
    expect(r).toMatchObject({ detected: 2, status: 'correct' });
  });

  test('a close call that leans the other way is still unsure, never marked wrong', () => {
    const r = classifyTone(chaoFrames([4.05, 5], base), seg, 'mandarin', 2, base);
    expect(r.status).toBe('unsure');
  });

  test('Mandarin 3rd tone whose low end goes creaky (voice drops out) still counts as 3', () => {
    expect(classifyTone(chaoFrames([2, 1, 1, 4], base, 0, 0.6), seg, 'mandarin', 3, base)).toMatchObject({ status: 'correct', detected: 3 });
    expect(classifyTone(chaoFrames([2, 1, 1, 4], base, 0, 0.4), seg, 'mandarin', 3, base).status).toBe('correct');
    const f = chaoFrames([2, 1, 1, 4], base, 0, 0.6);
    expect(classifyTone(f, seg, 'mandarin', 3, profileFromContour(f)).status).toBe('correct');
  });

  test('a 4th tone that fades out is not passed as a 3rd', () => {
    const r = classifyTone(chaoFrames([5, 1], base, 0, 0.6), seg, 'mandarin', 3, base);
    expect(r.detected).toBe(4);
    expect(r.status).not.toBe('correct');
  });
});
