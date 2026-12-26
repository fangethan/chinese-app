import { evaluate, passes } from '../../src/feedback/evaluate';
import { buildCorrection } from '../../src/feedback/correction';
import { romanizeWithTone, toneDescription, toneOrdinal } from '../../src/tones/describe';
import type { Evaluation, Syllable, Tone, ToneResult, SoundOutcome } from '../../src/types';

const syl = (char: string, base: string, tone: Tone): Syllable => ({ char, base, tone });
const tr = (expected: Tone, detected: Tone | null, status: ToneResult['status']): ToneResult =>
  ({ expected, detected, status, confidence: 0.5, contour: [], target: [] });
const segOk = (n: number) => ({ ok: true as const, segments: Array.from({ length: n }, (_, i) => ({ start: i, end: i + 0.5 })) });
const noSound: SoundOutcome = { ok: false, reason: 'offline' };
const graded = (e: Evaluation) => { if (e.kind !== 'graded') throw new Error('not graded'); return e; };

describe('evaluate', () => {
  test('segmentation silence -> retry silence', () => {
    expect(evaluate([syl('妈', 'ma', 1)], { ok: false, reason: 'silence' }, null, noSound)).toEqual({ kind: 'retry', reason: 'silence' });
  });
  test('segmentation mismatch -> retry mismatch', () => {
    expect(evaluate([syl('妈', 'ma', 1)], { ok: false, reason: 'mismatch' }, null, noSound)).toEqual({ kind: 'retry', reason: 'mismatch' });
  });
  test('every tone unsure -> retry unsure', () => {
    const e = evaluate([syl('你', 'ni', 2), syl('好', 'hao', 3)], segOk(2), [tr(2, null, 'unsure'), tr(3, null, 'unsure')], noSound);
    expect(e).toEqual({ kind: 'retry', reason: 'unsure' });
  });

  test('most tones unsure -> retry: too little was judged to grade (e.g. 2 of 3, or uncalibrated Cantonese level tones)', () => {
    const e = evaluate([syl('唔', 'm', 4), syl('該', 'goi', 1), syl('晒', 'saai', 3)], segOk(3),
      [tr(4, 4, 'correct'), tr(1, null, 'unsure'), tr(3, null, 'unsure')], noSound);
    expect(e).toEqual({ kind: 'retry', reason: 'unsure' });
  });

  test('one unclear syllable gets the benefit of the doubt: the rest is graded, not thrown away', () => {
    const e = graded(evaluate([syl('你', 'ni', 2), syl('好', 'hao', 3)], segOk(2), [tr(2, 2, 'correct'), tr(3, null, 'unsure')], noSound));
    expect(e.verdicts.map((v) => v.pass)).toEqual([true, true]);
    expect(e.score).toBe(100);
    // ...but a tone that was clearly wrong still is.
    const w = graded(evaluate([syl('你', 'ni', 2), syl('好', 'hao', 3)], segOk(2), [tr(2, 4, 'wrong'), tr(3, null, 'unsure')], noSound));
    expect(w.verdicts.map((v) => v.pass)).toEqual([false, true]);
  });
  test('every word of a phrase heard right counts, even when its tones could not be measured', () => {
    const zaoshanghao = [syl('早', 'zao', 3), syl('上', 'shang', 5), syl('好', 'hao', 3)];
    const heard = (...accuracy: number[]): SoundOutcome =>
      ({ ok: true, perSyllable: accuracy.map((a) => ({ accuracy: a, errorType: a ? 'None' : 'Mispronunciation' })) });
    const mismatch = { ok: false as const, reason: 'mismatch' as const };
    const e = graded(evaluate(zaoshanghao, mismatch, null, heard(100, 100, 100)));
    expect(passes(e)).toBe(true);
    expect(e.verdicts.map((v) => v.tone.status)).toEqual(['unsure', 'unsure', 'unsure']);
    // One word not heard right, or a single syllable (its tone is the word): say it again.
    expect(evaluate(zaoshanghao, mismatch, null, heard(100, 0, 100))).toEqual({ kind: 'retry', reason: 'mismatch' });
    expect(evaluate([syl('妈', 'ma', 1)], mismatch, null, heard(100))).toEqual({ kind: 'retry', reason: 'mismatch' });
  });
  test('one word heard right counts when its tone fits as far as can be told (a Cantonese level tone before calibrating)', () => {
    const si = [syl('詩', 'si', 1)];
    const heard = (accuracy: number): SoundOutcome => ({ ok: true, perSyllable: [{ accuracy, errorType: 'None' }] });
    expect(passes(graded(evaluate(si, segOk(1), [tr(1, 1, 'unsure')], heard(100))))).toBe(true);
    // Said with another shape, another word, or with no sound check: say it again.
    expect(evaluate(si, segOk(1), [tr(1, null, 'unsure')], heard(100))).toEqual({ kind: 'retry', reason: 'unsure' });
    expect(evaluate(si, segOk(1), [tr(1, 1, 'unsure')], heard(0))).toEqual({ kind: 'retry', reason: 'unsure' });
    expect(evaluate(si, segOk(1), [tr(1, 1, 'unsure')], noSound)).toEqual({ kind: 'retry', reason: 'unsure' });
  });
  test('tones correct, sound unavailable -> graded pass, score 100', () => {
    const e = graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], noSound));
    expect(e.verdicts[0].pass).toBe(true);
    expect(e.verdicts[0].sound).toBeNull();
    expect(e.score).toBe(100);
  });
  test('tone wrong -> fail', () => {
    const sound: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 90, errorType: 'None' }, { accuracy: 80, errorType: 'None' }] };
    const e = graded(evaluate([syl('你', 'ni', 2), syl('好', 'hao', 3)], segOk(2), [tr(2, 2, 'correct'), tr(3, 4, 'wrong')], sound));
    expect(e.verdicts.map((v) => v.pass)).toEqual([true, false]);
    expect(e.score).toBe(Math.round(((50 + 45) + (0 + 40)) / 2));
  });
  describe('passes', () => {
    const heard = (n: number, bad = -1): SoundOutcome => ({ ok: true, perSyllable: Array.from({ length: n }, (_, i) =>
      (i === bad ? { accuracy: 0, errorType: 'Mispronunciation' } : { accuracy: 100, errorType: 'None' })) });
    /** n syllables, the first `off` of them said with the wrong tone. */
    const said = (n: number, off: number, sound: SoundOutcome) => graded(evaluate(
      Array.from({ length: n }, () => syl('好', 'hao', 3)), segOk(n),
      Array.from({ length: n }, (_, i) => (i < off ? tr(3, 4, 'wrong') : tr(3, 3, 'correct'))), sound));
    test('every word heard right: it counts unless every tone was off', () => {
      expect(passes(said(3, 2, heard(3)))).toBe(true);
      expect(passes(said(2, 1, heard(2)))).toBe(true);
      expect(passes(said(3, 3, heard(3)))).toBe(false);
      expect(passes(said(2, 2, heard(2)))).toBe(false);
    });
    test('a single syllable needs its tone: it is what tells one word from another', () => {
      expect(passes(said(1, 1, heard(1)))).toBe(false);
    });
    test('a word that was not heard right, or not checked, gets no allowance', () => {
      expect(passes(said(3, 0, heard(3, 2)))).toBe(false);
      expect(passes(said(3, 1, heard(3, 2)))).toBe(false);
      expect(passes(said(3, 1, noSound))).toBe(false);
    });
  });
  test('sound below 60 fails even with correct tone', () => {
    const sound: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 55, errorType: 'Mispronunciation' }] };
    const e = graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], sound));
    expect(e.verdicts[0].pass).toBe(false);
  });
  test('sound unavailable -> graded, soundChecked false', () => {
    const e = graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], noSound));
    expect(e.soundChecked).toBe(false);
  });
  test('sound checked -> soundChecked true', () => {
    const s: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 95, errorType: 'None' }] };
    expect(graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], s)).soundChecked).toBe(true);
  });
  test('strict: accuracy 79 fails, 80 passes', () => {
    const at = (a: number): SoundOutcome => ({ ok: true, perSyllable: [{ accuracy: a, errorType: 'None' }] });
    expect(graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], at(79))).verdicts[0].pass).toBe(false);
    expect(graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], at(80))).verdicts[0].pass).toBe(true);
  });
  test('strict: high accuracy but Mispronunciation fails', () => {
    const s: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 95, errorType: 'Mispronunciation' }] };
    expect(graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], s)).verdicts[0].pass).toBe(false);
  });
  test('strict: sound ok but fewer results than syllables -> missing syllable fails', () => {
    const s: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 95, errorType: 'None' }] };
    const e = graded(evaluate([syl('你', 'ni', 2), syl('好', 'hao', 3)], segOk(2), [tr(2, 2, 'correct'), tr(3, 3, 'correct')], s));
    expect(e.verdicts[1].pass).toBe(false);
  });
});

describe('describe', () => {
  test('ordinals and descriptions', () => {
    expect(toneOrdinal(1)).toBe('first');
    expect(toneOrdinal(6)).toBe('sixth');
    expect(toneDescription('mandarin', 4)).toBe('falling sharply');
    expect(toneDescription('cantonese', 3)).toBe('mid and flat');
    expect(toneDescription('cantonese', 5)).toBe('rising from low to mid');
  });
  test.each([
    ['ma', 1, 'mā'], ['ma', 3, 'mǎ'], ['lüe', 4, 'lüè'], ['gou', 3, 'gǒu'], ['xie', 4, 'xiè'],
    ['gui', 4, 'guì'], ['liu', 2, 'liú'], ['nv', 3, 'nǚ'], ['xie', 5, 'xie'],
  ] as [string, Tone, string][])('pinyin %s%d -> %s', (base, tone, out) => {
    expect(romanizeWithTone('mandarin', base, tone)).toBe(out);
  });
  test('jyutping appends tone number', () => expect(romanizeWithTone('cantonese', 'si', 3)).toBe('si3'));
});

describe('buildCorrection', () => {
  test('Mandarin tone error, exact copy', () => {
    const e = graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 3, 'wrong')], noSound));
    const c = buildCorrection('mandarin', e)!;
    expect(c.text).toBe('Not quite. 妈 should be first tone, high and flat: mā. You said mǎ.');
    expect(c.spoken).toEqual([
      { text: 'Not quite.', lang: 'en' },
      { text: '妈', lang: 'mandarin', roman: 'ma1' },
      { text: 'should be first tone, high and flat.', lang: 'en' },
      { text: 'You said it with a third tone. Listen.', lang: 'en' },
      { text: '妈', lang: 'mandarin', roman: 'ma1' },
    ]);
  });
  test('Cantonese tone error, exact copy', () => {
    const e = graded(evaluate([syl('試', 'si', 3)], segOk(1), [tr(3, 1, 'wrong')], noSound));
    const c = buildCorrection('cantonese', e)!;
    expect(c.text).toBe('Not quite. 試 should be third tone, mid and flat: si3. You said si1.');
    expect(c.spoken.filter((p) => p.lang !== 'en')).toEqual([
      { text: '試', lang: 'cantonese', roman: 'si3' }, { text: '試', lang: 'cantonese', roman: 'si3' },
    ]);
  });
  test('a wrong tone that can’t be named says what it should be', () => {
    const e = graded(evaluate([syl('史', 'si', 2)], segOk(1), [tr(2, null, 'wrong')], noSound));
    const c = buildCorrection('cantonese', e)!;
    expect(c.text).toBe('Not quite. 史 should be second tone, rising from mid to high: si2.');
    expect(c.spoken.map((p) => p.text)).toEqual(['Not quite.', '史', 'should be second tone, rising from mid to high.', '史']);
  });
  test('sound-only error', () => {
    const sound: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 30, errorType: 'Mispronunciation' }] };
    const e = graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], sound));
    const c = buildCorrection('mandarin', e)!;
    expect(c.text).toBe('Not quite. Listen to 妈 again: mā.');
    expect(c.spoken).toEqual([
      { text: 'Not quite.', lang: 'en' }, { text: 'Listen to', lang: 'en' }, { text: '妈', lang: 'mandarin', roman: 'ma1' },
      { text: 'again.', lang: 'en' }, { text: '妈', lang: 'mandarin', roman: 'ma1' },
    ]);
  });
  test('every mistake is explained, in order, not just the worst one', () => {
    const sound: SoundOutcome = { ok: true, perSyllable: [
      { accuracy: 0, errorType: 'Mispronunciation' }, { accuracy: 0, errorType: 'Mispronunciation' }, { accuracy: 100, errorType: 'None' },
    ] };
    const e = graded(evaluate([syl('没', 'mei', 2), syl('关', 'guan', 1), syl('系', 'xi', 5)], segOk(3),
      [tr(2, 3, 'wrong'), tr(1, 1, 'correct'), tr(5, 5, 'correct')], sound));
    const c = buildCorrection('mandarin', e)!;
    expect(c.text).toBe('Not quite. 没 should be second tone, rising: méi. You said měi. Listen to 关 again: guān.');
    expect(c.spoken.filter((p) => p.lang === 'mandarin').map((p) => p.text)).toEqual(['没', '没', '关', '关']);
  });
  test('a pass with one tone off gives the tip as text only, without "Not quite"', () => {
    const sound: SoundOutcome = { ok: true, perSyllable: Array.from({ length: 3 }, () => ({ accuracy: 100, errorType: 'None' as const })) };
    const e = graded(evaluate([syl('没', 'mei', 2), syl('关', 'guan', 1), syl('系', 'xi', 5)], segOk(3),
      [tr(2, 3, 'wrong'), tr(1, 1, 'correct'), tr(5, 5, 'correct')], sound));
    expect(buildCorrection('mandarin', e)).toEqual({
      text: 'That counts. To sound better: 没 should be second tone, rising: méi. You said měi.', spoken: [],
    });
  });
  test('a sound that was only close counts, with a tip as text only', () => {
    const sound: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 80, errorType: 'None' }, { accuracy: 100, errorType: 'None' }] };
    const e = graded(evaluate([syl('您', 'nin', 2), syl('好', 'hao', 3)], segOk(2), [tr(2, 2, 'correct'), tr(3, 3, 'correct')], sound));
    expect(buildCorrection('mandarin', e)).toEqual({ text: 'That counts. To sound better: Listen to 您 again: nín.', spoken: [] });
  });
  test('all pass -> null', () => {
    const e = graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], noSound));
    expect(buildCorrection('mandarin', e)).toBeNull();
  });
});
