#!/usr/bin/env node
// Sentence checks (design 2026-12-14): Tencent's translator, the most accurate one we have, turns every course line back
// into English, for the tests to compare with the lesson's own. It runs on the Mac: nothing is sent anywhere.
// Usage: llama-server -m hy-mt3.gguf --port 3314 -c 4096 --parallel 4   (the model in src/lookup/tencent.ts), then
//        node scripts/back-translate.mjs <mandarin|cantonese>
// Only new and changed lines are translated. Writes content-checks/<lang>-tencent.json.
import fs from 'node:fs';
import { courseLines } from './course-lines.mjs';

const lang = process.argv[2];
if (!['mandarin', 'cantonese'].includes(lang)) throw new Error('usage: back-translate.mjs <mandarin|cantonese>');
const out = `content-checks/${lang}-tencent.json`;
const lines = courseLines(lang);
const known = new Map(fs.existsSync(out) ? Object.values(JSON.parse(fs.readFileSync(out, 'utf8'))).map((r) => [r.text, r.tencent]) : []);

async function translate(text) {
  const r = await fetch('http://127.0.0.1:3314/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [{ role: 'user', content: `Translate the following text into English. Note that you should **only output the translated result without any additional explanation**:\n\n${text}` }],
      temperature: 0,
      max_tokens: 200,
    }),
  });
  if (!r.ok) throw new Error(`${text}: ${r.status}`);
  return (await r.json()).choices[0].message.content.trim();
}

const save = () => {
  const rows = [...lines].filter(([, text]) => known.has(text)).sort(([a], [b]) => (a < b ? -1 : 1));
  fs.writeFileSync(out, `${JSON.stringify(Object.fromEntries(rows.map(([id, text]) => [id, { text, tencent: known.get(text) }])), null, 1)}\n`);
};

const todo = [...new Set(lines.values())].filter((text) => !known.has(text));
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < todo.length) {
    const i = next++;
    known.set(todo[i], await translate(todo[i]));
    if (i % 100 === 99) { save(); console.log(`${i + 1} of ${todo.length}`); }
  }
}));
save();
console.log(`${lang}: ${todo.length} translated, ${lines.size} lines → ${out}`);
