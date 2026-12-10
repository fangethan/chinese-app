// Builds the Cantonese dictionary for Look it up from CC-Canto (by Pleco Software, CC BY-SA 3.0,
// https://cantonese.org/download.html): pass the folder holding the unzipped cccanto-webdist.txt and
// cccedict-canto-readings-*.txt. Outputs:
//   assets/dict/cccanto.json       = [[traditional, simplified, pinyin, jyutping, "gloss/gloss"], ...]  spoken Cantonese words
//   assets/dict/canto-readings.json = { traditional: jyutping }  only where CC-Canto's reading differs from to-jyutping's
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
const readingsFile = readdirSync(src).find((f) => f.startsWith('cccedict-canto-readings'));
const readings = {};
for (const [, trad, , , jyut] of parse(readingsFile)) {
  const j = jyut.trim();
  if (!readings[trad] && guess(trad) !== j) readings[trad] = j;
}

writeFileSync(join(root, 'assets/dict/cccanto.json'), JSON.stringify(words));
writeFileSync(join(root, 'assets/dict/canto-readings.json'), JSON.stringify(readings));
console.log(`cccanto: ${words.length} words; readings that differ from to-jyutping: ${Object.keys(readings).length}`);
