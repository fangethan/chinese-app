#!/usr/bin/env node
// Builds the compact dictionary assets the app ships (design §7h).
// CC-CEDICT (CC BY-SA 4.0, https://www.mdbg.net/chinese/dictionary?page=cc-cedict) via the cedict-json package.
// Output: assets/dict/cedict.json = [[simplified, traditional, pinyin, "gloss/gloss"], ...]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = JSON.parse(readFileSync(join(root, 'node_modules/cedict-json/cedict.json'), 'utf8'));

// Glosses that don't help a learner look a word up.
const USELESS = /^(old |archaic |ancient )?variant of |^used in |^see [^ ]|^surname |^CL:|^Japanese variant of |^abbr\. for |^erhua variant of /i;

const out = [];
for (const e of src) {
  const glosses = e.english.filter((g) => !USELESS.test(g)).map((g) => g.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (glosses.length === 0) continue;
  out.push([e.simplified, e.traditional, e.pinyin.replace(/u:/g, 'ü'), glosses.join('/')]);
}
mkdirSync(join(root, 'assets/dict'), { recursive: true });
writeFileSync(join(root, 'assets/dict/cedict.json'), JSON.stringify(out));
console.log(`cedict: ${out.length} of ${src.length} entries`);
