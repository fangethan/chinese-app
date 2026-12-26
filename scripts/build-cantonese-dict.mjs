// Builds the Cantonese dictionary for Look it up from CC-Canto (by Pleco Software, CC BY-SA 3.0,
// https://cantonese.org/download.html): pass the folder holding the unzipped cccanto-webdist.txt and
// cccedict-canto-readings-*.txt. Outputs:
//   assets/dict/cccanto.dict       = [[traditional, simplified, pinyin, jyutping, "gloss/gloss"], ...]  spoken Cantonese words
//   assets/dict/canto-readings.json = { traditional: jyutping }  only where CC-Canto's reading is better than to-jyutping's
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ToJyutpingModule from 'to-jyutping';

const ToJyutping = ToJyutpingModule.default ?? ToJyutpingModule;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2];
if (!src) { console.error('usage: node scripts/build-cantonese-dict.mjs <folder with the unzipped CC-Canto files>'); process.exit(1); }

const LINE = /^(\S+) (\S+) \[([^\]]*)\] \{([^}]*)\}(?: \/(.*)\/)?/;
const parse = (file) => readFileSync(join(src, file), 'utf8').split('\n')
  .filter((l) => l && !l.startsWith('#')).map((l) => LINE.exec(l)).filter(Boolean);

const words = parse('cccanto-webdist.txt')
  .filter((m) => m[5])
  .map(([, trad, simp, pinyin, jyut, gloss]) => [trad, simp, pinyin.toLowerCase(), jyut.trim(), gloss.replace(/\s+#.*$/, '').trim()]);

const guess = (t) => {
  const list = ToJyutping.getJyutpingList(t);
  return list.some(([, j]) => !j) ? '' : list.map(([, j]) => j).join(' ');
};
// to-jyutping reads a single character, or a word it knows, as people say it: 燒賣 is maai2, though 賣 alone is maai6.
// The words it doesn't know it reads character by character, and there CC-Canto is better (上船 soeng5 syun4).
const knows = (t) => [...t].length === 1 || guess(t) !== [...t].map(guess).join(' ');
/** A few readings are typed wrong ("jat1 :cai3 si6 mat6", "can ci4 laam6 diu6"). */
const typo = (t, j) => /^\p{Script=Han}+$/u.test(t) && !new RegExp(`^([a-z]+[1-6] ?){${[...t].length}}$`).test(j);
const readingsFile = readdirSync(src).find((f) => f.startsWith('cccedict-canto-readings'));
const readings = {};
for (const [, trad, , , jyut] of parse(readingsFile)) {
  const j = jyut.trim().replace(/\s+/g, ' ');
  if (!readings[trad] && !typo(trad, j) && !(guess(trad) && (guess(trad) === j || knows(trad)))) readings[trad] = j;
}

writeFileSync(join(root, 'assets/dict/cccanto.dict'), JSON.stringify(words));
writeFileSync(join(root, 'assets/dict/canto-readings.json'), JSON.stringify(readings));
console.log(`cccanto: ${words.length} words; readings better than to-jyutping's: ${Object.keys(readings).length}`);
