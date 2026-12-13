jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import { buildWeakSpotUnit } from '../../src/weakspots/drill';
import { splitSyllable } from '../../src/weakspots/confusions';
import { getStages } from '../../src/content/course';
import { isUnitDone, isUnitUnlocked, type Progress } from '../../src/state/progress';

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
  const u3 = getStages('mandarin')[0].units[2]; // Tones 2 and 3
  const progress = { ...empty, doneUnits: [u3.id] };
  const unit = buildWeakSpotUnit('mandarin', ['tone:3>2'], progress, seq)!;
  const reached = getStages('mandarin').flatMap((s) => s.units
    .filter((u) => isUnitDone(progress, u.id) || isUnitUnlocked(progress, s, u))
    .flatMap((u) => u.items.filter((i) => i.spoken.some((sp) => sp.tone === 3))));
  const reachedTexts = new Set(reached.map((i) => i.text));
  expect(reachedTexts.has(u3.items.find((i) => i.spoken.some((sp) => sp.tone === 3))!.text)).toBe(true);
  const fromReached = unit.items.filter((i) => reachedTexts.has(i.text)).length;
  expect(fromReached).toBe(Math.min(unit.items.length, reachedTexts.size));
});

test('null when fewer than 3 course words contain it', () => {
  expect(buildWeakSpotUnit('mandarin', ['initial:qq>q'], empty, seq)).toBeNull();
});
