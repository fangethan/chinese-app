import fs from 'node:fs';
import { courseLines, sentenceCheckFailures } from '../../src/content/checks';
import type { Language } from '../../src/types';

// The gate (design 2026-12-14): every course line passes Apple back-translation (or matches a sentence people
// wrote on Tatoeba, or has a ruling) and the native-editor review. Edit a line → re-run the checks.
const read = (lang: Language, kind: string) => {
  const f = `content-checks/${lang}-${kind}.json`;
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
};

test.each(['mandarin', 'cantonese'] as Language[])('every %s line passes the sentence checks', (lang) => {
  expect(sentenceCheckFailures(courseLines(lang), read(lang, 'apple'), read(lang, 'human'), read(lang, 'review'))).toEqual([]);
});
