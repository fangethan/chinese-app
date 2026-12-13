#!/usr/bin/env node
/**
 * Build a course stage JSON from its plain-text source (content-src/<lang>-stage<N>.txt).
 *   node scripts/build-stage.mjs content-src/mandarin-stage1.txt src/content/course/mandarin-stage1.json
 *
 * One line per entry, fields separated by "|":
 *   H|stage|title|prefix|testUnit   header (testUnit: the unit whose "you" lines end the stage test, or 0)
 *   S|slot|text|roman|english[|spoken]   a word for {slot} in answer patterns
 *   U|title|goal                         a unit;  R|unit id,unit id…  the lessons it needs (scenarios)
 *   I|text|roman|english[|spoken]        an item          P|…  a phrase
 *   T|text|roman|english[|spoken]        their line       Y|…  your line
 *   O|text|roman[|spoken]                an accepted answer pattern for the last "you" line
 *   ST|title|english                     a story;  SS|text|roman|english  a sentence
 *   SQ|text|roman|english[|spoken]       a question;  SA|text|roman[|spoken]  an accepted answer
 * Lines starting with # and blank lines are ignored.
 */
import fs from 'node:fs';

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('usage: build-stage.mjs <source.txt> <out.json>'); process.exit(1); }

let header = null;
const slots = {};
const units = [];
const stories = [];
const withSpoken = (o, spoken) => (spoken ? { ...o, spoken } : o);

/** Minimum fields per line type (after the type itself). */
const FIELDS = { H: 4, S: 4, U: 2, R: 1, I: 3, P: 3, T: 3, Y: 3, O: 2, ST: 2, SS: 3, SQ: 3, SA: 2 };

fs.readFileSync(src, 'utf8').split('\n').forEach((raw, n) => {
  const line = raw.trimEnd();
  if (!line || line.startsWith('#')) return;
  const [kind, ...f] = line.split('|');
  const where = `${src}:line ${n + 1}`;
  const fail = (msg) => { throw new Error(`${where}: ${msg}`); };
  if (!(kind in FIELDS)) fail(`unknown line type "${kind}"`);
  if (f.length < FIELDS[kind] || f.slice(0, FIELDS[kind]).some((x) => !x.trim())) fail(`${kind} needs ${FIELDS[kind]} fields`);
  if (kind !== 'H' && !header) fail('missing H header line first');
  const unit = () => units.at(-1) ?? fail('no U line yet');
  const story = () => stories.at(-1) ?? fail('no ST line yet');
  switch (kind) {
    case 'H':
      if (header) fail('a second H header line');
      header = { stage: Number(f[0]), title: f[1], prefix: f[2], testUnit: Number(f[3]) };
      if (!Number.isInteger(header.stage) || !Number.isInteger(header.testUnit)) fail('stage and test unit must be numbers');
      break;
    case 'S': (slots[f[0]] ??= []).push(withSpoken({ text: f[1], roman: f[2], english: f[3] }, f[4])); break;
    case 'U': units.push({ id: `${header.prefix}-u${units.length + 1}`, title: f[0], goal: f[1], items: [], phrases: [], dialogue: [] }); break;
    case 'R': unit().requires = f[0].split(',').map((x) => x.trim()); break;
    case 'I': { const u = unit(); u.items.push(withSpoken({ id: `${u.id}-${u.items.length + 1}`, text: f[0], roman: f[1], english: f[2] }, f[3])); break; }
    case 'P': { const u = unit(); u.phrases.push(withSpoken({ id: `${u.id}-p${u.phrases.length + 1}`, text: f[0], roman: f[1], english: f[2] }, f[3])); break; }
    case 'T': case 'Y': {
      const u = unit();
      u.dialogue.push(withSpoken({ id: `${u.id}-d${u.dialogue.length + 1}`, speaker: kind === 'T' ? 'them' : 'you', text: f[0], roman: f[1], english: f[2] }, f[3]));
      break;
    }
    case 'O': {
      const d = unit().dialogue.at(-1);
      if (d?.speaker !== 'you') fail('O must follow a Y line');
      (d.open ??= []).push(withSpoken({ text: f[0], roman: f[1] }, f[2]));
      break;
    }
    case 'ST': stories.push({ id: `${header.prefix}-s${stories.length + 1}`, title: f[0], english: f[1], sentences: [], questions: [] }); break;
    case 'SS': { const s = story(); s.sentences.push({ id: `${s.id}-${s.sentences.length + 1}`, text: f[0], roman: f[1], english: f[2] }); break; }
    case 'SQ': { const s = story(); s.questions.push(withSpoken({ id: `${s.id}-q${s.questions.length + 1}`, text: f[0], roman: f[1], english: f[2], answers: [] }, f[3])); break; }
    case 'SA': {
      const q = story().questions.at(-1) ?? fail('SA must follow an SQ line');
      q.answers.push(withSpoken({ text: f[0], roman: f[1] }, f[2]));
      break;
    }
  }
});

if (!header) throw new Error(`${src}: missing H header line`);
if (header.testUnit && !units[header.testUnit - 1]) throw new Error(`${src}: test unit ${header.testUnit} does not exist`);
const test = header.testUnit ? units[header.testUnit - 1].dialogue.filter((l) => l.speaker === 'you').map((l) => l.id) : [];
fs.writeFileSync(out, JSON.stringify({ stage: header.stage, title: header.title, test, slots, stories, units }, null, 1));
console.log(`${out}: ${units.length} units, ${units.reduce((n, u) => n + u.items.length, 0)} items, ${stories.length} stories`);
