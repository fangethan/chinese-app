import fs from 'node:fs';
import { getScenarios, getStages } from '../../src/content/course';
import { getPracticeItems } from '../../src/content/practice';
import { buildCorrection } from '../../src/feedback/correction';
import type { Evaluation, Tone } from '../../src/types';

/** The web version's real clips (assets/voice). If this fails after a lesson change, run scripts/build-voice.py. */
const index = (name: string) => JSON.parse(fs.readFileSync(`assets/voice/${name}.dict`, 'utf8')) as Record<string, [number, number]>;
const mandarin = index('mandarin');

test('every Mandarin lesson text has its own clip, never one joined from pieces', () => {
  const units = [...getStages('mandarin').flatMap((s) => s.units), ...getScenarios('mandarin')];
  const stories = getStages('mandarin').flatMap((s) => s.stories);
  const texts = [
    ...units.flatMap((u) => [...u.items, ...u.phrases, ...u.dialogue.flatMap((l) => [l.item, ...(l.answers ?? [])])]),
    ...stories.flatMap((s) => [...s.sentences, ...s.questions.flatMap((q) => [q.item, ...q.answers])]),
    ...getPracticeItems('mandarin'),
  ].map((i) => i.text);
  expect(texts.length).toBeGreaterThan(2000);
  expect([...new Set(texts)].filter((t) => !mandarin[t])).toEqual([]);
});

test('every part of a spoken correction has a clip', () => {
  const en = index('en');
  const missing = new Set<string>();
  for (const tone of [1, 2, 3, 4, 5] as Tone[]) for (const detected of [1, 2, 3, 4, 5, null] as (Tone | null)[]) {
    const verdict = { pass: false, syllable: { char: '妈', base: 'ma', tone }, tone: { status: 'wrong', detected } };
    const said = buildCorrection('mandarin', { kind: 'graded', verdicts: [verdict] } as unknown as Extract<Evaluation, { kind: 'graded' }>)!.spoken;
    for (const p of said) if (!(p.lang === 'en' ? en : mandarin)[p.text]) missing.add(p.text);
  }
  expect([...missing]).toEqual([]);
});

test.each(['mandarin', 'en'])('the %s clips are all inside the sound file', (name) => {
  const size = fs.statSync(`assets/voice/${name}.voice`).size;
  expect(Math.max(...Object.values(index(name)).map(([, end]) => end))).toBe(size);
});
