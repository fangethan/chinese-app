import { confusionsFrom, describeWeakSpot } from '../../src/weakspots/confusions';
import { buildItems } from '../../src/content/practice';
import type { Evaluation, SoundOutcome, Tone } from '../../src/types';

const ev = (tones: [Tone, Tone | null, 'correct' | 'wrong'][], soundChecked = true): Evaluation => ({
  kind: 'graded', score: 0, worst: null, soundChecked,
  verdicts: tones.map(([expected, detected, status], i) => ({
    syllable: { char: String(i), base: 'x', tone: expected },
    tone: { expected, detected, status, confidence: 0.9, contour: [], target: [] },
    sound: null, pass: status === 'correct',
  })),
});
const heard = (h: string, n: number): SoundOutcome => ({ ok: true, perSyllable: Array.from({ length: n }, () => ({ accuracy: 100, errorType: 'None' as const })), heard: h });

const [ma3] = buildItems('mandarin', [{ id: 'a', text: '马', roman: 'ma3', english: 'horse' }]);
const [shi4] = buildItems('mandarin', [{ id: 'b', text: '是', roman: 'shi4', english: 'is' }]);
const [nei5] = buildItems('cantonese', [{ id: 'c', text: '你', roman: 'nei5', english: 'you' }]);
const [nihao] = buildItems('mandarin', [{ id: 'd', text: '你好', roman: 'ni3 hao3', english: 'hello' }]);

test('a wrong tone records "expected > heard"', () => {
  const r = confusionsFrom(ma3, ev([[3, 2, 'wrong']]), heard('马', 1));
  expect(r.mistakes).toContainEqual({ kind: 'tone', expected: '3', heard: '2' });
});

test('Mandarin: 是 heard as 四 records an initial confusion sh > s', () => {
  const r = confusionsFrom(shi4, ev([[4, 4, 'correct']]), heard('四', 1));
  expect(r.mistakes).toContainEqual({ kind: 'initial', expected: 'sh', heard: 's' });
  expect(r.mistakes.find((m) => m.kind === 'final')).toBeUndefined(); // shi / si both final -i
});

test('Cantonese: 你 heard as 李 records n > l', () => {
  const r = confusionsFrom(nei5, ev([[5, 5, 'correct']]), heard('李', 1));
  expect(r.mistakes).toContainEqual({ kind: 'initial', expected: 'n', heard: 'l' });
});

test('no sound confusions when the transcript length differs or sounds were not checked', () => {
  expect(confusionsFrom(nihao, ev([[2, 2, 'correct'], [3, 3, 'correct']]), heard('你', 2)).mistakes).toEqual([]);
  expect(confusionsFrom(shi4, ev([[4, 4, 'correct']], false), { ok: false, reason: 'offline' }).mistakes).toEqual([]);
});

test('correct targets: right tones, and initials/finals of characters heard right', () => {
  const r = confusionsFrom(nihao, ev([[2, 2, 'correct'], [3, 3, 'correct']]), heard('你好', 2));
  expect(r.correctTargets).toEqual(expect.arrayContaining(['tone:2', 'tone:3', 'initial:n', 'initial:h', 'final:i', 'final:ao']));
  expect(r.mistakes).toEqual([]);
});

test('plain-words descriptions', () => {
  expect(describeWeakSpot('tone:3>2', 'mandarin')).toBe('tone 3 comes out as tone 2');
  expect(describeWeakSpot('tone:1>5', 'mandarin')).toBe('tone 1 comes out as the neutral tone');
  expect(describeWeakSpot('initial:zh>z', 'mandarin')).toBe('zh comes out as z');
  expect(describeWeakSpot('final:ang>an', 'mandarin')).toBe('-ang comes out as -an');
  expect(describeWeakSpot('initial:ng>', 'cantonese')).toBe('ng comes out as no consonant');
});
