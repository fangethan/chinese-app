import { getPracticeItems, getPracticeItem } from '../../src/content/practice';
import type { Language } from '../../src/types';

describe.each<Language>(['mandarin', 'cantonese'])('%s practice items', (lang) => {
  const items = getPracticeItems(lang);
  test('12 items with unique ids', () => {
    expect(items).toHaveLength(12);
    expect(new Set(items.map((i) => i.id)).size).toBe(12);
  });
  test('one syllable per character, valid tones', () => {
    const max = lang === 'mandarin' ? 5 : 6;
    for (const it of items) {
      expect(it.syllables.map((s) => s.char).join('')).toBe(it.text);
      expect(it.spoken).toHaveLength(it.syllables.length);
      for (const s of it.syllables) {
        expect(s.tone).toBeGreaterThanOrEqual(1);
        expect(s.tone).toBeLessThanOrEqual(max);
        expect(s.base).toMatch(/^[a-zü]+$/);
      }
      expect(it.lang).toBe(lang);
      expect(it.english.length).toBeGreaterThan(0);
    }
  });
});

test('Mandarin spoken tones include sandhi', () => {
  const nihao = getPracticeItems('mandarin').find((i) => i.text === '你好')!;
  expect(nihao.syllables.map((s) => s.tone)).toEqual([3, 3]);
  expect(nihao.spoken.map((s) => s.tone)).toEqual([2, 3]);
});

test('Cantonese has the six si tones', () => {
  const si = getPracticeItems('cantonese').filter((i) => i.syllables.length === 1 && i.syllables[0].base === 'si');
  expect(si.map((i) => i.syllables[0].tone).sort()).toEqual([1, 2, 3, 4, 5, 6]);
});

test('lookup by id', () => {
  const first = getPracticeItems('cantonese')[0];
  expect(getPracticeItem(first.id)).toBe(first);
  expect(getPracticeItem('nope')).toBeUndefined();
});

describe('spoken override', () => {
  const { buildItems: build } = jest.requireActual('../../src/content/practice');
  test('content can give the tones as spoken (a pause stops 3-3 changes; 哪里 is ná li)', () => {
    const [it] = build('mandarin', [{ id: 'x', text: '哪里', roman: 'na3 li5', spoken: 'na2 li5', english: 'where' }]);
    expect(it.syllables.map((s: { tone: number }) => s.tone)).toEqual([3, 5]);
    expect(it.spoken.map((s: { tone: number }) => s.tone)).toEqual([2, 5]);
  });
  test('a spoken override must match the syllables', () => {
    expect(() => build('mandarin', [{ id: 'x', text: '哪里', roman: 'na3 li5', spoken: 'ma2 li5', english: 'where' }])).toThrow(/spoken/);
  });
});
