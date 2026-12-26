import { buildStageTest, scoreTest, placementPlan, fastTrackFrom } from '../../src/lessons/stageTest';
import type { CourseStage, CourseUnit } from '../../src/content/course';
import type { PracticeItem } from '../../src/content/types';

const item = (id: string): PracticeItem => ({ id, lang: 'cantonese', text: id, english: id, syllables: [], spoken: [] });
const unit = (id: string, index: number, n: number, tags?: string[]): CourseUnit => ({
  id, lang: 'cantonese', stage: 0, index, title: id, goal: '', phrases: [], dialogue: [], placementTags: tags,
  items: Array.from({ length: n }, (_, i) => item(`${id}-${i}`)),
});
const stage = (units: CourseUnit[]): CourseStage => ({ lang: 'cantonese', stage: 0, title: 'Sounds', units, testLines: [], stories: [] });
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

test('stage test: 10 Say it + 10 Recall it, alternating, no word twice (seeing one would give the other away)', () => {
  const ex = buildStageTest(stage([unit('a', 0, 8), unit('b', 1, 8), unit('c', 2, 8)]), rng(1));
  expect(ex.map((e) => e.kind)).toEqual(Array.from({ length: 10 }, () => ['say', 'recall']).flat());
  expect(new Set(ex.map((e) => e.itemId)).size).toBe(20);
});

test('a stage with test lines ends with one Recall it per line, in order', () => {
  const s = { ...stage([unit('a', 0, 8), unit('b', 1, 8)]), testLines: ['intro-1', 'intro-2'] };
  const ex = buildStageTest(s, rng(3));
  expect(ex).toHaveLength(18);
  expect(ex.slice(-2)).toEqual([{ kind: 'recall', itemId: 'intro-1' }, { kind: 'recall', itemId: 'intro-2' }]);
});

test('score is the percentage correct; 80 passes', () => {
  expect(scoreTest(['correct', 'correct', 'correct', 'correct', 'wrong'])).toBe(80);
  expect(scoreTest([])).toBe(0);
});

test('placement: one Say it per tagged item; units fast-tracked only when every tag passed', () => {
  const s = stage([
    unit('tones', 0, 3, ['t1', 't2', 't3']),
    unit('enter', 1, 4, ['entering']),
    unit('plain', 2, 4),
  ]);
  const plan = placementPlan(s);
  expect(plan.exercises.every((e) => e.kind === 'say')).toBe(true);
  expect(plan.exercises.map((e) => e.itemId)).toEqual(['tones-0', 'tones-1', 'tones-2', 'enter-0', 'enter-1']);
  expect(plan.tagOf).toMatchObject({ 'tones-0': 't1', 'tones-2': 't3', 'enter-0': 'entering', 'enter-1': 'entering' });
  expect(fastTrackFrom(s, ['t1', 't2', 't3'])).toEqual(['tones']);
  expect(fastTrackFrom(s, ['t1', 't3', 'entering'])).toEqual(['enter']);
});

test('placement: one tag per item checks up to 2 items for each distinct sound', () => {
  const s = stage([unit('flat', 0, 6, ['t1', 't3', 't6', 't1', 't3', 't6'])]);
  const plan = placementPlan(s);
  expect(plan.exercises.map((e) => e.itemId)).toEqual(['flat-0', 'flat-3', 'flat-1', 'flat-4', 'flat-2', 'flat-5']);
  expect(fastTrackFrom(s, ['t1', 't3'])).toEqual([]);
  expect(fastTrackFrom(s, ['t1', 't3', 't6'])).toEqual(['flat']);
});
