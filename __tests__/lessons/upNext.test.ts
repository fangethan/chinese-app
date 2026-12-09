import { getStages } from '../../src/content/course';
import { upNext, wordsLearned } from '../../src/lessons/upNext';
import type { Progress } from '../../src/state/progress';

const progress = (over: Partial<Progress> = {}): Progress => ({
  doneUnits: [], struggling: [], tonesOnly: [], tests: {}, flagged: [], fastTracked: [], stories: {}, ...over,
});
const s0 = getStages('mandarin')[0];
const s1 = getStages('mandarin')[1];
const allDone = (s: typeof s0) => s.units.map((u) => u.id);

test('a brand-new learner starts with the first lesson', () => {
  expect(upNext('mandarin', progress(), [])).toEqual({ kind: 'lesson', unit: s0.units[0], stage: s0 });
});

test('a lesson in progress comes first', () => {
  const u = s0.units[3];
  expect(upNext('mandarin', progress({ doneUnits: [s0.units[0].id] }), [u.id])).toEqual({ kind: 'continue', unit: u, stage: s0 });
});

test('otherwise the next lesson not yet done, in an open stage', () => {
  const p = progress({ doneUnits: [...allDone(s0), s1.units[0].id], tests: { 0: { score: 90, passed: true } } });
  expect(upNext('mandarin', p, [])).toEqual({ kind: 'lesson', unit: s1.units[1], stage: s1 });
});

test('all lessons of a stage done → its story, then its test', () => {
  const p = progress({ doneUnits: [...allDone(s0), ...allDone(s1)], tests: { 0: { score: 90, passed: true } } });
  expect(upNext('mandarin', p, [])).toEqual({ kind: 'story', story: s1.stories[0], stage: s1 });
  const withStories = { ...p, stories: Object.fromEntries(s1.stories.map((s) => [s.id, { score: 80 }])) };
  expect(upNext('mandarin', withStories, [])).toEqual({ kind: 'test', stage: s1 });
});

test('Stage 0 has no stories: straight to its test', () => {
  expect(upNext('mandarin', progress({ doneUnits: allDone(s0) }), [])).toEqual({ kind: 'test', stage: s0 });
});

test('everything built is done → caught up', () => {
  const stages = getStages('mandarin');
  const p = progress({
    doneUnits: stages.flatMap(allDone),
    tests: Object.fromEntries(stages.map((s) => [s.stage, { score: 90, passed: true }])),
    stories: Object.fromEntries(stages.flatMap((s) => s.stories).map((s) => [s.id, { score: 90 }])),
  });
  expect(upNext('mandarin', p, [])).toEqual({ kind: 'done' });
});

test('words learned = words and phrases of finished lessons', () => {
  const u = s0.units[0];
  expect(wordsLearned('mandarin', progress({ doneUnits: [u.id] }))).toBe(u.items.length + u.phrases.length);
});
