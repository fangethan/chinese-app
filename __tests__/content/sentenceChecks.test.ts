// Loads the 10 MB dictionary.
jest.setTimeout(60000);
import fs from 'node:fs';
import { courseLines, dictionaryAgrees, notDictionaryWords, sameAsMandarin, sentenceCheckFailures } from '../../src/content/checks';
import { loadDictionary } from '../../src/lookup/dictionary';
import type { Language } from '../../src/types';

// The gate (design 2026-12-14). Edit a line → re-run the checks (scripts/pull-backtranslations.sh,
// scripts/match-tatoeba.mjs) and review it.
const read = (lang: Language, kind: string) => {
  const f = `content-checks/${lang}-${kind}.json`;
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
};

beforeAll(() => loadDictionary());

test.each(['mandarin', 'cantonese'] as Language[])('every %s vocabulary item is made of CC-CEDICT / CC-Canto words', (lang) => {
  expect(notDictionaryWords(courseLines(lang))).toEqual([]);
});

// Back-translations come from the phone (app/dev/backtranslate); until a language's file is pulled, its check waits.
for (const lang of ['mandarin', 'cantonese'] as Language[]) {
  (fs.existsSync(`content-checks/${lang}-apple.json`) ? test : test.skip)(`every ${lang} line passes back-translation (or the dictionary, Tatoeba, a ruling) and review`, () => {
    expect(sentenceCheckFailures(courseLines(lang), read(lang, 'apple'), read(lang, 'human'), read(lang, 'review'), dictionaryAgrees)).toEqual([]);
  });
}

test('every Cantonese line written exactly like its Mandarin line has a register ruling', () => {
  const review = read('cantonese', 'review');
  const unruled = sameAsMandarin(courseLines('mandarin'), courseLines('cantonese'))
    .filter((id) => !review[id]?.verdict.startsWith('ruling: '));
  expect(unruled).toEqual([]);
});
