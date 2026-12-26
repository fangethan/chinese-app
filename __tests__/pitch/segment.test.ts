import { segmentSyllables } from '../../src/pitch/segment';
import { frames } from '../helpers/frames';

test('two voiced runs separated by 50 ms -> two segments', () => {
  const r = segmentSyllables(frames([['u', 5], ['v', 200, 20], ['u', 5], ['v', 180, 20], ['u', 5]]), 2);
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.segments).toHaveLength(2);
  expect(r.segments[0].start).toBeCloseTo(0.05, 2);
  expect(r.segments[0].end).toBeCloseTo(0.25, 2);
  expect(r.segments[1].start).toBeCloseTo(0.30, 2);
});

test('short gaps (<30 ms) do not split', () => {
  const r = segmentSyllables(frames([['v', 200, 20], ['u', 2], ['v', 200, 20]]), 1);
  expect(r.ok && r.segments.length).toBe(1);
});

test('one long run, expected 2 -> split in two', () => {
  const r = segmentSyllables(frames([['v', (i) => (i < 25 ? 250 : 160), 50]]), 2);
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.segments).toHaveLength(2);
  expect(r.segments[0].end).toBeCloseTo(0.25, 2); // splits at the pitch jump
});

test('three runs, expected 2 -> closest pair merged', () => {
  const r = segmentSyllables(frames([['v', 200, 20], ['u', 4], ['v', 200, 20], ['u', 15], ['v', 200, 20]]), 2);
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.segments).toHaveLength(2);
  expect(r.segments[0].end).toBeCloseTo(0.44, 2);
});

test('all unvoiced -> silence', () => {
  expect(segmentSyllables(frames([['u', 100]]), 1)).toEqual({ ok: false, reason: 'silence' });
});

test('a short sharp syllable is heard (a native 大 has 0.14 s of voice); under 0.1 s is silence', () => {
  expect(segmentSyllables(frames([['v', 200, 14], ['u', 50]]), 1).ok).toBe(true);
  expect(segmentSyllables(frames([['v', 200, 9], ['u', 50]]), 1)).toEqual({ ok: false, reason: 'silence' });
});

test('five runs, expected 1 -> mismatch', () => {
  const spec: any[] = [];
  for (let i = 0; i < 5; i++) spec.push(['v', 200, 10], ['u', 6]);
  expect(segmentSyllables(frames(spec), 1)).toEqual({ ok: false, reason: 'mismatch' });
});

test('runs under 60 ms are dropped as noise', () => {
  const r = segmentSyllables(frames([['v', 200, 4], ['u', 10], ['v', 200, 30]]), 1);
  expect(r.ok && r.segments.length).toBe(1);
});

test('hint with the right length is returned unchanged', () => {
  const hint = [{ start: 0.1, end: 0.3 }, { start: 0.35, end: 0.6 }];
  expect(segmentSyllables(frames([['v', 200, 60]]), 2, hint)).toEqual({ ok: true, segments: hint });
});

test('hint with the wrong length is ignored', () => {
  const r = segmentSyllables(frames([['v', 200, 30]]), 1, [{ start: 0, end: 0.1 }, { start: 0.1, end: 0.2 }]);
  expect(r.ok && r.segments.length).toBe(1);
});
