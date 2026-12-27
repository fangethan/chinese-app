#!/usr/bin/env node
// What people really say for an English word, from sentences people translated on Tatoeba (CC BY 2.0 FR): "passport" is
// 护照 there, never the dictionary's 通关文牒.
// Usage: node scripts/build-everyday-words.mjs [dataDir] [out], with the same files as match-tatoeba.mjs.
// Output: { answers: { passport: "护照", father: "父亲,爸爸" (best first) }, uses: { 护照: sentences that use it, up to 30 } }.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { plainForms, unjoined } from '../src/lookup/coreWords.ts';

const [dataDir = path.join(os.homedir(), '.honeytalk-data/tatoeba'), out = 'assets/dict/everyday.dict'] = process.argv.slice(2);
const MIN_SENTENCES = 3;
const MIN_TOGETHER = 2;
const MIN_SCORE = 0.05;
const MOST_USES = 30;

const add = (map, key, value) => map.set(key, (map.get(key) ?? new Set()).add(value));
const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
const tsv = (name) => fs.readFileSync(path.join(dataDir, name), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
const english = (text) => unjoined(text.toLowerCase().replace(/’/g, "'")).match(/[a-z]+(?:'[a-z]+)?/g) ?? [];

// The dictionary's words, the English words in their meanings, and the meanings that are one word.
const simplifiedOf = new Map();
const mentions = new Map();
const means = new Map();
for (const [simplified, traditional, , gloss] of JSON.parse(fs.readFileSync('assets/dict/cedict.dict', 'utf8'))) {
  simplifiedOf.set(simplified, simplified);
  if (!simplifiedOf.has(traditional)) simplifiedOf.set(traditional, simplified);
  for (const sense of gloss.replace(/\([^)]*\)/g, ' ').split(/[/;]/)) {
    const words = english(sense.trim().replace(/^to /, ''));
    if (words.length === 1) add(means, simplified, words[0]);
    for (const w of words) for (const form of [w, ...plainForms(w)]) add(mentions, simplified, form);
  }
}
const longest = [...simplifiedOf.keys()].reduce((most, w) => Math.max(most, w.length), 0);
/** The dictionary words in a Chinese sentence, longest first, Simplified. */
function chinese(text) {
  const words = new Set();
  for (const run of text.match(/\p{Script=Han}+/gu) ?? []) {
    for (let i = 0, size; i < run.length; i += size) {
      size = Math.min(longest, run.length - i);
      while (size > 1 && !simplifiedOf.has(run.slice(i, i + size))) size--;
      const word = run.slice(i, i + size);
      words.add(simplifiedOf.get(word) ?? word);
    }
  }
  return words;
}

const mandarin = new Map(tsv('cmn_sentences.tsv').map(([id, , text]) => [id, chinese(text)]));
const uses = new Map();
for (const words of mandarin.values()) for (const c of words) count(uses, c);

const translations = new Map();
for (const [cmn, eng] of tsv('cmn-eng_links.tsv')) if (mandarin.has(cmn)) add(translations, eng, mandarin.get(cmn));
const pairs = [];
for await (const line of readline.createInterface({ input: fs.createReadStream(path.join(dataDir, 'eng_sentences.tsv')) })) {
  const [id, , text] = line.split('\t');
  for (const words of translations.get(id) ?? []) pairs.push([english(text), words]);
}

const vocabulary = new Set(pairs.flatMap(([words]) => words));
const englishCount = new Map();
const chineseCount = new Map();
const together = new Map();
for (const [words, theirs] of pairs) {
  for (const c of theirs) count(chineseCount, c);
  for (const w of new Set(words.flatMap((x) => [x, plainForms(x).find((f) => vocabulary.has(f)) ?? x]))) {
    count(englishCount, w);
    if (!together.has(w)) together.set(w, new Map());
    for (const c of theirs) count(together.get(w), c);
  }
}

// The word used most often in the translations of its sentences, if the dictionary agrees; one that means just that first.
const answers = {};
const exactly = new Set();
for (const [w, n] of [...englishCount].sort()) {
  if (n < MIN_SENTENCES || w.length < 2) continue;
  const best = [...together.get(w)]
    .filter(([c, both]) => both >= MIN_TOGETHER && mentions.get(c)?.has(w))
    .map(([c, both]) => ({ c, score: (2 * both) / (n + chineseCount.get(c)), exact: means.get(c)?.has(w) ? 1 : 0 }))
    .filter(({ score }) => score >= MIN_SCORE)
    .sort((a, b) => b.exact - a.exact || b.score - a.score);
  if (best.length === 0) continue;
  answers[w] = best.slice(0, 2).map(({ c }) => c).join(',');
  if (best[0].exact) exactly.add(w);
}
// "asked" is looked up as "ask". Kept only when a word means just that ("meeting" 会议, but not "walking" 活字典 "walking dictionary").
for (const w of Object.keys(answers)) if (!exactly.has(w) && plainForms(w).some((f) => answers[f])) delete answers[w];

const used = Object.fromEntries([...uses].filter(([c, n]) => n > 1 && simplifiedOf.has(c)).sort().map(([c, n]) => [c, Math.min(n, MOST_USES)]));
fs.writeFileSync(out, JSON.stringify({ answers, uses: used }));
console.log(`${pairs.length} translated sentences → ${Object.keys(answers).length} English words, ${Object.keys(used).length} Chinese words in use`);
