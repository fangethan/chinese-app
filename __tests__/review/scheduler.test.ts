import { Rating } from 'ts-fsrs';
import { fromStored, gradeFrom, reviewCard, seedCard, toStored } from '../../src/review/scheduler';

const DAY = 24 * 3600 * 1000;
const now = new Date('2026-12-09T09:00:00Z');

test('grades come from how it was said, never self-rated', () => {
  expect(gradeFrom({ outcome: 'wrong', tonesOnly: false, score: 40, firstTry: true })).toBe(Rating.Again);
  expect(gradeFrom({ outcome: 'correct', tonesOnly: true, score: 100, firstTry: true })).toBe(Rating.Hard); // sounds not checked
  expect(gradeFrom({ outcome: 'correct', tonesOnly: false, score: 90, firstTry: true })).toBe(Rating.Good);
  expect(gradeFrom({ outcome: 'correct', tonesOnly: false, score: 100, firstTry: false })).toBe(Rating.Good);
  expect(gradeFrom({ outcome: 'correct', tonesOnly: false, score: 100, firstTry: true })).toBe(Rating.Easy);
});

test('a just-learned item comes back on a later day; a missed one is due now', () => {
  expect(seedCard(now, false).due.getTime()).toBeGreaterThanOrEqual(now.getTime() + DAY);
  expect(seedCard(now, true).due.getTime()).toBeLessThanOrEqual(now.getTime());
});

test('getting it wrong brings it back sooner than getting it right', () => {
  const later = new Date(now.getTime() + 3 * DAY);
  const card = seedCard(now, false);
  const wrong = reviewCard(card, Rating.Again, later);
  const right = reviewCard(card, Rating.Good, later);
  expect(wrong.due.getTime()).toBeLessThan(right.due.getTime());
  expect(right.due.getTime()).toBeGreaterThan(later.getTime() + DAY);
});

test('cards survive being saved as JSON (dates come back as dates)', () => {
  const card = reviewCard(seedCard(now, false), Rating.Good, new Date(now.getTime() + 3 * DAY));
  const back = fromStored(JSON.parse(JSON.stringify(toStored(card))));
  expect(back.due).toBeInstanceOf(Date);
  expect(back.due.getTime()).toBe(card.due.getTime());
  expect(back.stability).toBe(card.stability);
  expect(back.reps).toBe(card.reps);
});
