import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SENTENCES = [
  ['我的护照在哪里？', "Where's my passport?"],
  ['我丢了护照。', "I've lost my passport."],
  ['請出示護照。', 'Passports, please.'],
  ['唐僧带着通关文牒。', 'The monk carried a pass.'],
];

test('an English word gets the word people translate it with, and each Chinese word how many sentences use it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'everyday-'));
  const write = (name: string, rows: string[]) => fs.writeFileSync(path.join(dir, name), `${rows.join('\n')}\n`);
  write('cmn_sentences.tsv', SENTENCES.map(([chinese], i) => `${i}\tcmn\t${chinese}`));
  write('eng_sentences.tsv', SENTENCES.map(([, english], i) => `${100 + i}\teng\t${english}`));
  write('cmn-eng_links.tsv', SENTENCES.map((_, i) => `${i}\t${100 + i}`));
  const out = path.join(dir, 'out.json');
  execFileSync('node', ['scripts/build-everyday-words.mjs', dir, out], { stdio: 'pipe' });
  const { answers, uses } = JSON.parse(fs.readFileSync(out, 'utf8'));
  expect(answers).toEqual({ passport: '护照' }); // "passports" is looked up as "passport"; "my" and "pass" are too rare here
  expect(uses['护照']).toBe(3); // Traditional counted too
  expect(uses['通关文牒']).toBeUndefined(); // used once
});
