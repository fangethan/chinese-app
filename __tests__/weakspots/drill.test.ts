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
  // A final that only one or two course words contain, found from the course so the test holds as stages are added.
  const words = new Map<string, Set<string>>();
  for (const it of getStages('mandarin').flatMap((s) => s.units.flatMap((u) => u.items))) {
    for (const s of it.spoken) {
      const { final } = splitSyllable('mandarin', s.base);
      if (!words.has(final)) words.set(final, new Set());
      words.get(final)!.add(it.text);
    }
  }
  const rare = [...words].find(([, texts]) => texts.size < 3)?.[0];
  expect(rare).toBeDefined();
  expect(buildWeakSpotUnit('mandarin', [`final:${rare}>x`], empty, seq)).toBeNull();
});

test('prefers words from units already reached', () => {
  const stages = getStages('mandarin');
  const u3 = stages[0].units[2]; // Tones 2 and 3
  const unit = buildWeakSpotUnit('mandarin', ['tone:3>2'], { ...empty, doneUnits: [u3.id] }, seq)!;
  const ids = (units: { items: { id: string }[] }[]) => new Set(units.flatMap((u) => u.items.map((i) => i.id)));
  const done = ids([u3]);
  const locked = ids(stages.slice(2).flatMap((s) => s.units)); // Stage 2 on waits for the Stage 1 test
  expect(unit.items.some((i) => done.has(i.id))).toBe(true);
  expect(unit.items.some((i) => locked.has(i.id))).toBe(false);
});

test('null when fewer than 3 course words contain it', () => {
  expect(buildWeakSpotUnit('mandarin', ['initial:qq>q'], empty, seq)).toBeNull();
});
