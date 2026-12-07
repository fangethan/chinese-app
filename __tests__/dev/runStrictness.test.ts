jest.mock('../../src/speech/recognize', () => ({ checkSounds: jest.fn() }));
jest.mock('../../src/feedback/analyze', () => ({ analyzeAttempt: jest.fn() }));

import { runStrictness, type StrictnessDeps } from '../../src/dev/runStrictness';
import type { StrictnessEntry } from '../../src/dev/strictnessCapture';
import type { Evaluation, SoundOutcome } from '../../src/types';

const verdict = (pass: boolean) => ({
  syllable: { char: '妈', base: 'ma', tone: 1 as const },
  tone: { expected: 1 as const, detected: pass ? 1 as const : 3 as const, status: pass ? 'correct' as const : 'wrong' as const, confidence: 0.9, contour: [], target: [] },
  sound: null, pass,
});
const graded = (pass: boolean, soundChecked = true): Evaluation =>
  ({ kind: 'graded', verdicts: [verdict(pass)], score: pass ? 100 : 0, worst: pass ? null : 0, soundChecked });

function deps(ev: Evaluation, sound: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' }): StrictnessDeps {
  return {
    readWav: async () => new Uint8Array([1]),
    wavUri: (f) => `file:///doc/strictness/${f}`,
    checkSounds: jest.fn(async () => sound),
    analyzeAttempt: jest.fn(() => ({ evaluation: ev })) as any,
  };
}
const entry = (expect: 'pass' | 'fail', note = 'n'): StrictnessEntry => ({ file: 'a.wav', itemId: 'm-ma1', expect, note });

test('a mistake that passes is reported as slipped through, with what was heard', async () => {
  const [r] = await runStrictness([entry('fail', 'said ma3 (tone)')], deps(graded(true)));
  expect(r.outcome).toBe('slipped-through');
  expect(r.heard).toBe('妈');
});

test('a mistake that fails is ok', async () => {
  expect((await runStrictness([entry('fail')], deps(graded(false))))[0].outcome).toBe('ok');
});

test('a careful attempt that fails is reported as wrongly failed', async () => {
  expect((await runStrictness([entry('pass')], deps(graded(false))))[0].outcome).toBe('wrongly-failed');
});

test('a careful attempt that gets "try again" is wrongly failed', async () => {
  expect((await runStrictness([entry('pass')], deps({ kind: 'retry', reason: 'unsure' })))[0].outcome).toBe('wrongly-failed');
});

test('a careful attempt that passes is ok', async () => {
  expect((await runStrictness([entry('pass')], deps(graded(true))))[0].outcome).toBe('ok');
});

test('sounds not checked and the mistake is not a tone mistake -> not judged', async () => {
  const d = deps(graded(true, false), { ok: false, reason: 'offline' });
  expect((await runStrictness([entry('fail', 'z instead of zh')], d))[0].outcome).toBe('not-judged');
});

test('uses the real recording, the saved calibration, and runs one entry at a time', async () => {
  const d = deps(graded(true));
  const profile = { centerHz: 180, stPerChao: 2.2, calibrated: true };
  await runStrictness([{ ...entry('pass'), profile }, { ...entry('pass'), file: 'b.wav' }], d);
  expect(d.checkSounds).toHaveBeenNthCalledWith(1, 'file:///doc/strictness/a.wav', '妈', 'mandarin');
  expect((d.analyzeAttempt as jest.Mock).mock.calls[0][2]).toEqual(profile);
  expect((d.analyzeAttempt as jest.Mock).mock.calls[1][2]).toBeNull();
});

test('unknown item is reported, not thrown', async () => {
  const [r] = await runStrictness([{ ...entry('pass'), itemId: 'nope' }], deps(graded(true)));
  expect(r.outcome).toBe('wrongly-failed');
  expect(r.detail).toMatch(/unknown item/);
});

test('recordings saved inside a lesson (course item ids) are checked, not reported unknown', async () => {
  const [r] = await runStrictness([{ file: 'a.wav', itemId: 'm0-u2-1', expect: 'pass', note: 'n' }], deps(graded(true)));
  expect(r.outcome).toBe('ok');
});
