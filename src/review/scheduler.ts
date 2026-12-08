import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs';

/** Daily review scheduling (design §6.6, §7o): FSRS by day, graded from the speaking result. */
const scheduler = fsrs(generatorParameters({ enable_short_term: false, enable_fuzz: true }));

export type ReviewCard = Card;

/** How the answer went, as the speaking panel reported it. */
export interface SpokenAnswer {
  outcome: 'correct' | 'wrong';
  /** Sounds weren't checked (offline): never above Hard (§7b, §7d). */
  tonesOnly: boolean;
  score: number;
  /** Right on the first attempt, with no try-again. */
  firstTry: boolean;
}

export function gradeFrom(a: SpokenAnswer): Grade {
  if (a.outcome !== 'correct') return Rating.Again;
  if (a.tonesOnly) return Rating.Hard;
  return a.firstTry && a.score >= 100 ? Rating.Easy : Rating.Good;
}

export function reviewCard(card: ReviewCard, rating: Grade, now: Date): ReviewCard {
  return scheduler.next(card, now, rating).card;
}

/** A card for an item first met today: just learned → as if answered Good; missed or struggling → due now. */
export function seedCard(now: Date, missed: boolean): ReviewCard {
  const empty = createEmptyCard(now);
  return missed ? empty : reviewCard(empty, Rating.Good, now);
}

type Stored = Omit<ReviewCard, 'due' | 'last_review'> & { due: string; last_review?: string };

export const toStored = (c: ReviewCard): Stored => ({
  ...c, due: c.due.toISOString(), last_review: c.last_review ? new Date(c.last_review).toISOString() : undefined,
});

export const fromStored = (s: Stored): ReviewCard => ({
  ...s, due: new Date(s.due), last_review: s.last_review ? new Date(s.last_review) : undefined,
} as ReviewCard);
