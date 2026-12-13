import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  fastTrackUnits, isStageTestUnlocked, isStageUnlocked, isUnitDone, isUnitUnlocked,
  loadProgress, markUnitDone, recordStageTest, type Progress,
} from '../../src/state/progress';
import type { CourseStage, CourseUnit } from '../../src/content/course';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const unit = (id: string, index: number, stage = 0): CourseUnit =>
  ({ id, lang: 'mandarin', stage, index, title: id, goal: '', items: [], phrases: [], dialogue: [] });
const stage0: CourseStage = { lang: 'mandarin', stage: 0, title: 'Sounds', units: [unit('a', 0), unit('b', 1), unit('c', 2)], testLines: [], stories: [] };
const stage1: CourseStage = { lang: 'mandarin', stage: 1, title: 'Survival', units: [unit('d', 0, 1)], testLines: [], stories: [] };
const p = (over: Partial<Progress> = {}): Progress =>
  ({ doneUnits: [], struggling: [], tonesOnly: [], tests: {}, flagged: [], fastTracked: [], stories: {}, ...over });

beforeEach(() => AsyncStorage.clear());

test('first unit of stage 0 is open; the next opens when the previous is done', () => {
  expect(isUnitUnlocked(p(), stage0, stage0.units[0])).toBe(true);
  expect(isUnitUnlocked(p(), stage0, stage0.units[1])).toBe(false);
  expect(isUnitUnlocked(p({ doneUnits: ['a'] }), stage0, stage0.units[1])).toBe(true);
});

test('fast-tracked units count as done', () => {
  expect(isUnitDone(p({ fastTracked: ['a'] }), 'a')).toBe(true);
  expect(isUnitUnlocked(p({ fastTracked: ['a'] }), stage0, stage0.units[1])).toBe(true);
});

test('stage test opens only when every unit is done', () => {
  expect(isStageTestUnlocked(p({ doneUnits: ['a', 'b'] }), stage0)).toBe(false);
  expect(isStageTestUnlocked(p({ doneUnits: ['a', 'b'], fastTracked: ['c'] }), stage0)).toBe(true);
});

test('stages 0 (tones) and 1 are open from the start; later stages open at 80% on the previous test', () => {
  expect(isStageUnlocked(p(), 0)).toBe(true);
  expect(isStageUnlocked(p(), 1)).toBe(true);
  expect(isUnitUnlocked(p(), stage1, stage1.units[0])).toBe(true);
  expect(isStageUnlocked(p(), 2)).toBe(false);
  expect(isStageUnlocked(p({ tests: { 1: { score: 75, passed: false } } }), 2)).toBe(false);
  expect(isStageUnlocked(p({ tests: { 1: { score: 80, passed: true } } }), 2)).toBe(true);
});

test('saving: unit done, stage test (pass is kept even after a lower retake), fast-track', async () => {
  await markUnitDone('mandarin', 'a', { done: ['x'], struggling: ['y'], tonesOnly: [] });
  await recordStageTest('mandarin', 0, 85, ['q']);
  await recordStageTest('mandarin', 0, 60, ['r']);
  await fastTrackUnits('mandarin', ['b']);
  const saved = await loadProgress('mandarin');
  expect(saved.doneUnits).toEqual(['a']);
  expect(saved.struggling).toEqual(['y']);
  expect(saved.tests[0]).toEqual({ score: 85, passed: true });
  expect(saved.flagged.sort()).toEqual(['q', 'r']);
  expect(saved.fastTracked).toEqual(['b']);
  expect(await loadProgress('cantonese')).toEqual(p());
});

test('a finished story keeps its best score', async () => {
  const { recordStory } = jest.requireActual('../../src/state/progress');
  expect((await loadProgress('mandarin')).stories).toEqual({});
  await recordStory('mandarin', 'm1-s1', 75);
  await recordStory('mandarin', 'm1-s1', 50);
  expect((await loadProgress('mandarin')).stories).toEqual({ 'm1-s1': { score: 75 } });
});
