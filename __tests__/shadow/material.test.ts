jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
import { getStages } from '../../src/content/course';
import { shadowLines, shuffled } from '../../src/shadow/material';
import type { Progress } from '../../src/state/progress';

const progress = (over: Partial<Progress> = {}): Progress => ({
  doneUnits: [], struggling: [], tonesOnly: [], tests: {}, flagged: [], fastTracked: [], stories: {}, ...over,
});
const s1 = getStages('mandarin')[1];

test('nothing learned yet → nothing to shadow', () => {
  expect(shadowLines('mandarin', progress())).toEqual([]);
});

test('phrases and conversation lines (both speakers) of finished lessons, in lesson order', () => {
  const u = s1.units[0];
  const lines = shadowLines('mandarin', progress({ doneUnits: [u.id] }));
  const texts = lines.map((l) => l.text);
  for (const p of u.phrases) expect(texts).toContain(p.text);
  for (const d of u.dialogue) expect(texts).toContain(d.item.text);
  expect(texts).not.toContain(s1.units[1].phrases[0].text);
  expect(new Set(texts).size).toBe(texts.length); // the same words once
});

test('sentences of finished stories join; unfinished stories don’t', () => {
  const story = s1.stories[0];
  const lines = shadowLines('mandarin', progress({ stories: { [story.id]: { score: 75 } } }));
  expect(lines.map((l) => l.text)).toEqual(story.sentences.map((s) => s.text));
});

test('lessons skipped by placement or test-out count as finished', () => {
  const u = s1.units[2];
  expect(shadowLines('mandarin', progress({ fastTracked: [u.id] })).length).toBeGreaterThan(0);
});

test('shuffling keeps every line exactly once', () => {
  const xs = Array.from({ length: 20 }, (_, i) => i);
  let seed = 7;
  const out = shuffled(xs, () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; });
  expect([...out].sort((a, b) => a - b)).toEqual(xs);
  expect(out).not.toEqual(xs);
});

test('Stage 0 lessons (sounds, few phrases) give their words to shadow', () => {
  const u = getStages('mandarin')[0].units[0];
  const texts = shadowLines('mandarin', progress({ doneUnits: [u.id] })).map((l) => l.text);
  expect(texts).toEqual(expect.arrayContaining(u.items.map((i) => i.text)));
});
