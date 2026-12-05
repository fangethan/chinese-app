import { analyzeAttempt } from '../../src/feedback/analyze';
import { getPracticeItem } from '../../src/content/practice';
import { makeWav } from '../helpers/wav';
import { synth } from '../helpers/signal';

const offline = { ok: false as const, reason: 'offline' as const };
const pad = (s: Float32Array) => [...new Float32Array(3200), ...s, ...new Float32Array(3200)];

test('flat high voice on 妈 (tone 1) -> graded pass', () => {
  const wav = makeWav(pad(synth(0.4, () => 220)));
  const r = analyzeAttempt(wav, getPracticeItem('m-ma1')!, null, offline);
  expect(r.evaluation.kind).toBe('graded');
  if (r.evaluation.kind === 'graded') expect(r.evaluation.verdicts[0].pass).toBe(true);
});

test('falling voice on 妈 -> wrong, detected 4', () => {
  const wav = makeWav(pad(synth(0.4, (t) => 300 - 250 * t)));
  const r = analyzeAttempt(wav, getPracticeItem('m-ma1')!, null, offline);
  expect(r.evaluation.kind).toBe('graded');
  if (r.evaluation.kind === 'graded') expect(r.evaluation.verdicts[0].tone).toMatchObject({ status: 'wrong', detected: 4 });
});

test('silence -> retry silence', () => {
  const r = analyzeAttempt(makeWav(Array(16000).fill(0)), getPracticeItem('m-ma1')!, null, offline);
  expect(r.evaluation).toEqual({ kind: 'retry', reason: 'silence' });
});

test('two syllables 你好 graded against spoken tones 2-3', () => {
  const rise = synth(0.3, (t) => 180 + 200 * t);
  const dip = synth(0.35, (t) => 170 - 120 * t);
  const wav = makeWav(pad(Float32Array.from([...rise, ...new Float32Array(1200), ...dip])));
  const r = analyzeAttempt(wav, getPracticeItem('m-nihao')!, null, offline);
  expect(r.evaluation.kind).not.toBe('retry');
  if (r.evaluation.kind === 'graded') expect(r.evaluation.verdicts.map((v) => v.tone.expected)).toEqual([2, 3]);
});
