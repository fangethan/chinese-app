import { confusionsFrom, describeWeakSpot, splitSyllable } from '../../src/weakspots/confusions';
import { buildItems } from '../../src/content/practice';
import type { Evaluation, SoundOutcome, Tone } from '../../src/types';

const ev = (tones: [Tone, Tone | null, 'correct' | 'wrong'][], soundChecked = true): Evaluation => ({
  kind: 'graded', score: 0, soundChecked,
  verdicts: tones.map(([expected, detected, status], i) => ({
    syllable: { char: String(i), base: 'x', tone: expected },
    tone: { expected, detected, status, confidence: 0.9, contour: [], target: [] },
    sound: null, pass: status === 'correct',
  })),
});
const heard = (h: string, n: number): SoundOutcome => ({ ok: true, perSyllable: Array.from({ length: n }, () => ({ accuracy: 100, errorType: 'None' as const })), heard: h });

const [ma3] = buildItems('mandarin', [{ id: 'a', text: '马', roman: 'ma3', english: 'horse' }]);
const [shi4] = buildItems('mandarin', [{ id: 'b', text: '是', roman: 'shi4', english: 'is' }]);
const [nihao] = buildItems('mandarin', [{ id: 'd', text: '你好', roman: 'ni3 hao3', english: 'hello' }]);
/** `text` heard as `as`, tones right. */
const heardAs = (text: string, roman: string, as: string, lang: 'mandarin' | 'cantonese' = 'mandarin') => {
  const [item] = buildItems(lang, [{ id: text, text, roman, english: '' }]);
  return confusionsFrom(item, ev(item.spoken.map((s) => [s.tone, s.tone, 'correct'])), heard(as, item.spoken.length));
};

test('a wrong tone records "expected > heard"', () => {
  const r = confusionsFrom(ma3, ev([[3, 2, 'wrong']]), heard('马', 1));
  expect(r.mistakes).toContainEqual({ kind: 'tone', expected: '3', heard: '2' });
});

test('Mandarin: 不是 heard as 不四 records an initial confusion sh > s', () => {
  const r = heardAs('不是', 'bu2 shi4', '不四');
  expect(r.mistakes).toContainEqual({ kind: 'initial', expected: 'sh', heard: 's' });
  expect(r.mistakes.find((m) => m.kind === 'final')).toBeUndefined(); // shi / si both final -i
});

test('Cantonese: 你好 heard as 李好 records n > l', () => {
  expect(heardAs('你好', 'nei5 hou2', '李好', 'cantonese').mistakes).toContainEqual({ kind: 'initial', expected: 'n', heard: 'l' });
});

test('one syllable on its own is misheard too often to call its sound a mistake; heard right, it still counts', () => {
  expect(heardAs('是', 'shi4', '四').mistakes).toEqual([]);
  expect(heardAs('是', 'shi4', '是').correctTargets).toEqual(expect.arrayContaining(['initial:sh', 'final:i']));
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
  expect(heardAs('没有', 'mei2 you3', '没六').mistakes).toEqual([{ kind: 'initial', expected: '', heard: 'l' }]);
});

test('鱼 heard as 女: no fake final confusion (both ü)', () => {
  expect(heardAs('吃鱼', 'chi1 yu2', '吃女').mistakes.filter((m) => m.kind === 'final')).toEqual([]);
});

test('去 heard as 粗: catches ü → u as well as q → c', () => {
  expect(heardAs('不去', 'bu2 qu4', '不粗').mistakes).toEqual(expect.arrayContaining([
    { kind: 'initial', expected: 'q', heard: 'c' }, { kind: 'final', expected: 'ü', heard: 'u' },
  ]));
});

test('a heard reading that is not a Mandarin syllable (嗯 ng) is ignored', () => {
  expect(heardAs('好人', 'hao3 ren2', '好嗯').mistakes).toEqual([]);
});
