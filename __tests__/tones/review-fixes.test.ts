import { classifyTone } from '../../src/tones/classify';
import type { PitchFrame, SpeakerProfile } from '../../src/types';

const cal: SpeakerProfile = { centerHz: 200, stPerChao: 2.5, calibrated: true };
const uncal: SpeakerProfile = { ...cal, calibrated: false };

/** 10 ms frames; f(i) gives Chao value or null for unvoiced. */
const fr = (n: number, f: (i: number) => number | null, p = cal): PitchFrame[] =>
  Array.from({ length: n }, (_, i) => {
    const c = f(i);
    return { t: i * 0.01 + 0.005, hz: c === null ? null : p.centerHz * 2 ** (((c - 3) * p.stPerChao) / 12) };
  });

test('C1: uncalibrated Cantonese level tone that matches expected is still unsure', () => {
  const flat = fr(30, () => 3);
  expect(classifyTone(flat, { start: 0, end: 0.3 }, 'cantonese', 3, uncal).status).toBe('unsure');
  expect(classifyTone(flat, { start: 0, end: 0.3 }, 'cantonese', 1, uncal).status).toBe('unsure');
});

test('C1: uncalibrated Cantonese contour tones are still graded', () => {
  const rise = fr(30, (i) => 2 + (3 * i) / 29);
  expect(classifyTone(rise, { start: 0, end: 0.3 }, 'cantonese', 2, uncal).status).toBe('correct');
});

test('I2: neutral tone with little voicing -> unsure', () => {
  const f = fr(20, (i) => (i < 3 ? 3 : null));
  expect(classifyTone(f, { start: 0, end: 0.2 }, 'mandarin', 5, cal).status).toBe('unsure');
});

test('I2: short but fully stressed fall on a neutral syllable -> unsure, not correct', () => {
  const f = fr(20, (i) => 5 - (4 * i) / 19);
  expect(classifyTone(f, { start: 0, end: 0.2 }, 'mandarin', 5, cal).status).toBe('unsure');
});

test('I2: short, flat-ish neutral -> correct', () => {
  const f = fr(15, (i) => 2.6 - (0.6 * i) / 14);
  expect(classifyTone(f, { start: 0, end: 0.15 }, 'mandarin', 5, cal).status).toBe('correct');
});

test('I3: T4 voiced only for its first 55% -> correct: it fell, then went creaky', () => {
  const f = fr(30, (i) => (i < 17 ? 5 - (4 * i) / 29 : null));
  expect(classifyTone(f, { start: 0, end: 0.3 }, 'mandarin', 4, cal).status).toBe('correct');
});

test('I3: internal voicing gap over 60 ms -> unsure', () => {
  const f = fr(30, (i) => (i >= 10 && i < 17 ? null : 5));
  expect(classifyTone(f, { start: 0, end: 0.3 }, 'mandarin', 1, cal).status).toBe('unsure');
});

test('I3: unvoiced initial consonant (first 35%) is fine', () => {
  const f = fr(30, (i) => (i < 10 ? null : 5));
  expect(classifyTone(f, { start: 0, end: 0.3 }, 'mandarin', 1, cal).status).toBe('correct');
});
