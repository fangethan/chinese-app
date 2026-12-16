import type { CourseUnit } from '../content/course';

/** Hear it, Say it, Recall it, Shadow it, Use it (design §7g). */
export type ExerciseKind = 'tone-id' | 'say' | 'recall' | 'shadow' | 'use';
export interface Exercise { kind: ExerciseKind; itemId: string }
export type Outcome = 'correct' | 'wrong' | 'retry';

export interface ItemState {
  correct: number;
  wrong: number;
  tonesOnly: number;
  status: 'new' | 'learning' | 'done' | 'struggling';
}

interface Track extends ItemState {
  id: string;
  /** Phrases (Shadow it) and dialogue lines (Use it) are said once, after the items. */
  isPhrase: boolean;
  /** A "you" line of the unit's dialogue (Use it), served in conversation order. */
  isLine: boolean;
  toneIdDone: boolean;
  /** Earliest step this track may be served again. */
  availableAt: number;
  /** Came back after a wrong attempt: serve as soon as it's available. */
  due: boolean;
}

export interface Session {
  unitId: string;
  tracks: Track[];
  /** Number of exercises answered so far. */
  step: number;
  lastItemId: string | null;
  /** The exercise on screen (kept after a retry). */
  current: Exercise | null;
  rand: () => number;
}

/** Correct attempts needed per item. */
export const CORRECT_TO_LEARN = 3;
/** Wrong spoken attempts before an item is set aside (flagged for review). */
export const WRONG_LIMIT = 6;
/** After a correct attempt, the item waits this many steps (= at least 2 other exercises in between). */
const GAP_AFTER_CORRECT = 3;

const unfinished = (t: Track) => t.status !== 'done' && t.status !== 'struggling';

/** Which part of a unit to run: the whole lesson, or just its conversation (design §7m). */
export type UnitPart = 'all' | 'conversation';

export function createSession(unit: CourseUnit, rand: () => number = Math.random, opts: { part?: UnitPart } = {}): Session {
  const track = (id: string, isPhrase: boolean, isLine = false): Track => ({
    id, isPhrase, isLine, toneIdDone: isPhrase, availableAt: 0, due: false,
    correct: 0, wrong: 0, tonesOnly: 0, status: 'new',
  });
  const lines = unit.dialogue.filter((l) => l.speaker === 'you').map((l) => track(l.item.id, true, true));
  return {
    unitId: unit.id,
    tracks: opts.part === 'conversation'
      ? lines
      : [...unit.items.map((i) => track(i.id, false)), ...unit.phrases.map((p) => track(p.id, true)), ...lines],
    step: 0,
    lastItemId: null,
    current: null,
    rand,
  };
}

function kindFor(t: Track): ExerciseKind {
  if (t.isLine) return 'use';
  if (t.isPhrase) return 'shadow';
  // Hear it is a word's next turn once it has been said correctly: never asked about a word you haven't met.
  if (!t.toneIdDone && t.correct > 0) return 'tone-id';
  if (t.correct === 0) return 'say';
  return t.correct % 2 === 1 ? 'recall' : 'say';
}

/** The next exercise, or null when every item is learned (or set aside). */
export function nextExercise(s: Session): Exercise | null {
  if (s.current) return s.current;

  const items = s.tracks.filter((t) => !t.isPhrase);
  const itemsStarted = items.every((t) => t.correct > 0 || !unfinished(t));
  // Only the next line of the conversation can be asked.
  const nextLine = s.tracks.find((t) => t.isLine && unfinished(t));
  const candidates = s.tracks.filter((t) => unfinished(t) && (!t.isPhrase || itemsStarted) && (!t.isLine || t === nextLine));
  if (candidates.length === 0) return null;

  const notLast = candidates.filter((t) => t.id !== s.lastItemId);
  const pool = notLast.length > 0 ? notLast : candidates;
  const ready = pool.filter((t) => t.availableAt <= s.step);

  let pick: Track;
  if (ready.length > 0) {
    pick = ready.find((t) => t.due)
      ?? [...ready].sort((a, b) => a.correct - b.correct || s.tracks.indexOf(a) - s.tracks.indexOf(b))[0];
  } else {
    // Everything is cooling down: take whichever is free soonest rather than stall.
    pick = [...pool].sort((a, b) => a.availableAt - b.availableAt || s.tracks.indexOf(a) - s.tracks.indexOf(b))[0];
  }
  return { kind: kindFor(pick), itemId: pick.id };
}

/** Record the result of an exercise. Returns a new session. */
export function recordOutcome(s: Session, ex: Exercise, outcome: Outcome, tonesOnly = false): Session {
  if (outcome === 'retry') return { ...s, current: ex };

  const servedAt = s.step;
  const tracks = s.tracks.map((t) => {
    if (t.id !== ex.itemId) return t;
    const n: Track = { ...t, due: false };
    if (ex.kind === 'tone-id') {
      n.toneIdDone = true; // ear training: doesn't count toward learning
      return n;
    }
    if (outcome === 'correct') {
      n.correct += 1;
      if (tonesOnly) n.tonesOnly += 1;
      n.status = n.correct >= (t.isPhrase ? 1 : CORRECT_TO_LEARN) ? 'done' : 'learning';
      n.availableAt = servedAt + GAP_AFTER_CORRECT;
    } else {
      n.wrong += 1;
      if (n.wrong >= WRONG_LIMIT) n.status = 'struggling';
      n.availableAt = servedAt + (s.rand() < 0.5 ? 2 : 3); // back as the 2nd or 3rd exercise
      n.due = true;
    }
    return n;
  });
  return { ...s, tracks, step: servedAt + 1, lastItemId: ex.itemId, current: null };
}

export function sessionSummary(s: Session): { done: string[]; struggling: string[]; tonesOnly: string[] } {
  const items = s.tracks.filter((t) => !t.isPhrase);
  return {
    done: items.filter((t) => t.status === 'done').map((t) => t.id),
    struggling: items.filter((t) => t.status === 'struggling').map((t) => t.id),
    tonesOnly: items.filter((t) => t.tonesOnly > 0).map((t) => t.id),
  };
}

/**
 * Progress: items done or set aside out of all items, and right answers out of those needed (each word needs
 * CORRECT_TO_LEARN), so the bar moves with every right answer, not only when a word is finished.
 */
export function sessionProgress(s: Session): { finished: number; total: number; right: number; needed: number } {
  const words = s.tracks.filter((t) => !t.isPhrase);
  // Conversation practice has no words: count its lines instead.
  const items = words.length > 0 ? words : s.tracks.filter((t) => t.isLine);
  const need = (t: Track) => (t.isPhrase ? 1 : CORRECT_TO_LEARN);
  return {
    finished: items.filter((t) => !unfinished(t)).length,
    total: items.length,
    right: items.reduce((a, t) => a + (unfinished(t) ? Math.min(t.correct, need(t)) : need(t)), 0),
    needed: items.reduce((a, t) => a + need(t), 0),
  };
}
