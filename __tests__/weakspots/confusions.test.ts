import { confusionsFrom, describeWeakSpot, splitSyllable } from '../../src/weakspots/confusions';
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

describe('Mandarin spelling rules are not sounds', () => {
  test.each([
    ['you', '', 'iou'], ['yu', '', 'ü'], ['yue', '', 'üe'], ['yuan', '', 'üan'], ['yi', '', 'i'], ['ying', '', 'ing'],
    ['wu', '', 'u'], ['wei', '', 'uei'], ['wen', '', 'uen'], ['wo', '', 'uo'],
    ['ju', 'j', 'ü'], ['qu', 'q', 'ü'], ['xue', 'x', 'üe'], ['jun', 'j', 'ün'],
    ['liu', 'l', 'iou'], ['gui', 'g', 'uei'], ['dun', 'd', 'uen'], ['lü', 'l', 'ü'], ['nü', 'n', 'ü'],
    ['zhi', 'zh', 'i'], ['shang', 'sh', 'ang'],
  ])('%s → initial "%s", final "%s"', (syl, initial, final) => {
    expect(splitSyllable('mandarin', syl)).toEqual({ initial, final });
  });
});

test('Cantonese: syllabic ng and m, gw/kw', () => {
  expect(splitSyllable('cantonese', 'ng')).toEqual({ initial: '', final: 'ng' });
  expect(splitSyllable('cantonese', 'm')).toEqual({ initial: '', final: 'm' });
  expect(splitSyllable('cantonese', 'gwok')).toEqual({ initial: 'gw', final: 'ok' });
});

test('有 heard as 六: an initial confusion only (both are -iou)', () => {
  const [you3] = buildItems('mandarin', [{ id: 'y', text: '有', roman: 'you3', english: 'have' }]);
  const r = confusionsFrom(you3, ev([[3, 3, 'correct']]), heard('六', 1));
  expect(r.mistakes).toEqual([{ kind: 'initial', expected: '', heard: 'l' }]);
});

test('鱼 heard as 女: no fake final confusion (both ü)', () => {
  const [yu2] = buildItems('mandarin', [{ id: 'y2', text: '鱼', roman: 'yu2', english: 'fish' }]);
  const r = confusionsFrom(yu2, ev([[2, 2, 'correct']]), heard('女', 1));
  expect(r.mistakes.filter((m) => m.kind === 'final')).toEqual([]);
});

test('去 heard as 粗: catches ü → u as well as q → c', () => {
  const [qu4] = buildItems('mandarin', [{ id: 'q', text: '去', roman: 'qu4', english: 'go' }]);
  const r = confusionsFrom(qu4, ev([[4, 4, 'correct']]), heard('粗', 1));
  expect(r.mistakes).toEqual(expect.arrayContaining([
    { kind: 'initial', expected: 'q', heard: 'c' }, { kind: 'final', expected: 'ü', heard: 'u' },
  ]));
});

test('a heard reading that is not a Mandarin syllable (嗯 ng) is ignored', () => {
  const [ren2] = buildItems('mandarin', [{ id: 'r', text: '人', roman: 'ren2', english: 'person' }]);
  const r = confusionsFrom(ren2, ev([[2, 2, 'correct']]), heard('嗯', 1));
  expect(r.mistakes.filter((m) => m.kind !== 'tone')).toEqual([]);
});
