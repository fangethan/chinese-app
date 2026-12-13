#!/usr/bin/env node
// Sentence checks (design 2026-12-14): find course lines that people wrote on Tatoeba (CC-BY 2.0 FR).
// Usage: node scripts/match-tatoeba.mjs <mandarin|cantonese> [dataDir] [out]
// dataDir defaults to ~/.honeytalk-data/tatoeba (never committed); out to content-checks/<lang>-human.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const [lang, dataDir = path.join(os.homedir(), '.honeytalk-data/tatoeba'), out = `content-checks/${lang}-human.json`] = process.argv.slice(2);
const code = { mandarin: 'cmn', cantonese: 'yue' }[lang];
if (!code) throw new Error('usage: match-tatoeba.mjs <mandarin|cantonese> [dataDir] [out]');

// Traditional → simplified, per character, from the dictionary's word pairs: both sides normalise the same way.
const toSimple = new Map();
for (const [simplified, traditional] of JSON.parse(fs.readFileSync('assets/dict/cedict.json', 'utf8'))) {
  if (simplified.length !== traditional.length) continue;
  for (let i = 0; i < simplified.length; i++) if (simplified[i] !== traditional[i] && !toSimple.has(traditional[i])) toSimple.set(traditional[i], simplified[i]);
}
const norm = (text) => [...text.replace(/[^\p{Script=Han}\p{L}\p{N}]/gu, '')].map((c) => toSimple.get(c) ?? c).join('');

// Course lines with their Chinese, from the built lesson JSON (plain Node can't import the app's courseLines).
// Accepted answers are left out on purpose: their ids come from the app filling in slots ({food} …), and they
// have no English to compare; the native-editor review covers them.
const lines = new Map();
for (const f of fs.readdirSync('src/content/course').filter((n) => n.startsWith(`${lang}-stage`) && n.endsWith('.json'))) {
  const stage = JSON.parse(fs.readFileSync(path.join('src/content/course', f), 'utf8'));
  const add = (x) => { if (x?.id && x.text && !lines.has(x.id)) lines.set(x.id, x.text); };
  for (const u of stage.units) [...u.items, ...(u.phrases ?? []), ...(u.dialogue ?? [])].forEach(add);
  for (const st of stage.stories ?? []) [...st.sentences, ...st.questions].forEach(add);
}
const byNorm = new Map();
for (const [id, text] of lines) {
  const k = norm(text);
  if (k) byNorm.set(k, [...(byNorm.get(k) ?? []), id]);
}

const tsv = (name) => fs.readFileSync(path.join(dataDir, name), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
const found = new Map(); // tatoeba id → course ids
for (const [id, , text] of tsv(`${code}_sentences.tsv`)) {
  const ids = byNorm.get(norm(text));
  if (ids) found.set(Number(id), ids);
}
const engIds = new Map(); // tatoeba id → english ids
for (const [a, b] of tsv(`${code}-eng_links.tsv`)) if (found.has(Number(a))) engIds.set(Number(a), [...(engIds.get(Number(a)) ?? []), Number(b)]);
const wanted = new Set([...engIds.values()].flat());
const english = new Map();
const rl = readline.createInterface({ input: fs.createReadStream(path.join(dataDir, 'eng_sentences.tsv')) });
for await (const l of rl) {
  const [id, , text] = l.split('\t');
  if (wanted.has(Number(id))) english.set(Number(id), text);
}

const result = {};
for (const [tid, ids] of [...found].sort((x, y) => x[0] - y[0])) {
  for (const id of ids) {
    if (result[id]) continue;
    result[id] = { text: lines.get(id), tatoeba: tid, english: (engIds.get(tid) ?? []).map((e) => english.get(e)).filter(Boolean) };
  }
}
const sorted = Object.fromEntries(Object.keys(result).sort().map((k) => [k, result[k]]));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(sorted, null, 1) + '\n');
console.log(`${lang}: ${Object.keys(sorted).length} of ${lines.size} course lines match a Tatoeba sentence → ${out}`);
