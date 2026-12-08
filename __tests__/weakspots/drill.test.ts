jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import { buildWeakSpotUnit } from '../../src/weakspots/drill';
import { splitSyllable } from '../../src/weakspots/confusions';
import { getStages } from '../../src/content/course';
import type { Progress } from '../../src/state/progress';

const empty: Progress = { doneUnits: [], struggling: [], tonesOnly: [], tests: {}, flagged: [], fastTracked: [], stories: {} };
const seq = () => 0.42;

test('builds a drill from course words containing the weak tone', () => {
  const unit = buildWeakSpotUnit('mandarin', ['tone:3>2'], empty, seq)!;
  expect(unit.id).toBe('weak-mandarin');
  expect(unit.items.length).toBeGreaterThanOrEqual(3);
  expect(unit.items.length).toBeLessThanOrEqual(6);
  for (const it of unit.items) expect(it.spoken.some((s) => s.tone === 3)).toBe(true);
});

test('matches initials too (sh comes out as s)', () => {
  const unit = buildWeakSpotUnit('mandarin', ['initial:sh>s'], empty, seq)!;
  for (const it of unit.items) expect(it.spoken.some((s) => splitSyllable('mandarin', s.base).initial === 'sh')).toBe(true);
});

test('Stage 1 gives zh enough words for a drill', () => {
  expect(buildWeakSpotUnit('mandarin', ['initial:zh>z'], empty, seq)?.items.length).toBeGreaterThanOrEqual(3);
});

test('a weak spot with fewer than 3 course words gets no drill', () => {
  expect(buildWeakSpotUnit('mandarin', ['final:iong>ong'], empty, seq)).toBeNull();
});

test('prefers words from units already reached', () => {
  const u3 = getStages('mandarin')[0].units[2]; // Tones 2 and 3
  const unit = buildWeakSpotUnit('mandarin', ['tone:3>2'], { ...empty, doneUnits: [u3.id] }, seq)!;
  const reachedIds = new Set(u3.items.map((i) => i.id));
  const fromReached = unit.items.filter((i) => reachedIds.has(i.id)).length;
  expect(fromReached).toBe(Math.min(unit.items.length, u3.items.filter((i) => i.spoken.some((s) => s.tone === 3)).length));
});

test('null when fewer than 3 course words contain it', () => {
  expect(buildWeakSpotUnit('mandarin', ['initial:qq>q'], empty, seq)).toBeNull();
});
