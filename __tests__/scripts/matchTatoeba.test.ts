import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const match = (lang: string, files: Record<string, string>) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tatoeba-'));
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body);
  const out = path.join(dir, 'out.json');
  execFileSync('node', ['scripts/match-tatoeba.mjs', lang, dir, out], { stdio: 'pipe' });
  return JSON.parse(fs.readFileSync(out, 'utf8'));
};

test('a course line written by people on Tatoeba is matched, simplified or traditional, with its English', () => {
  const r = match('mandarin', {
    'cmn_sentences.tsv': '10\tcmn\t我想買這個。\n11\tcmn\t这是完全无关的句子。\n',
    'cmn-eng_links.tsv': '10\t20\n',
    'eng_sentences.tsv': "20\teng\tI want to buy this.\n21\teng\tUnrelated.\n",
  });
  expect(r['m2-u1-d2']).toEqual({ text: '我想买这个', tatoeba: 10, english: ['I want to buy this.'] });
  expect(Object.values(r).some((v: any) => v.tatoeba === 11)).toBe(false);
});
