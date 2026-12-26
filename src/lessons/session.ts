import type { CourseUnit } from '../content/course';

/** Say it, Recall it, Shadow it, Use it (design §7g). */
export type ExerciseKind = 'say' | 'recall' | 'shadow' | 'use';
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
  /** Earliest step this track may be served again. */
  availableAt: number;
}

export interface Session {
  unitId: string;
  tracks: Track[];
  /** Number of exercises answered so far. */
  step: number;
  lastItemId: string | null;
  /** The exercise on screen (kept after a retry). */
  current: Exercise | null;
}

/** Questions per item: Say it, then Recall it. Right or wrong, Continue moves on; Daily review repeats it on later days. */
const QUESTIONS = 2;
/** After an answer, the item waits this many steps (= at least 2 other exercises in between). */
const GAP_AFTER_ANSWER = 3;

const answered = (t: Track) => t.correct + t.wrong;
const needed = (t: Track) => (t.isPhrase ? 1 : QUESTIONS);
const unfinished = (t: Track) => t.status !== 'done' && t.status !== 'struggling';

/** Which part of a unit to run: the whole lesson, or just its conversation (design §7m). */
export type UnitPart = 'all' | 'conversation';

export function createSession(unit: CourseUnit, opts: { part?: UnitPart } = {}): Session {
  const track = (id: string, isPhrase: boolean, isLine = false): Track => ({
    id, isPhrase, isLine, availableAt: 0,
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
  };
}

function kindFor(t: Track): ExerciseKind {
  if (t.isLine) return 'use';
  if (t.isPhrase) return 'shadow';
  return answered(t) === 0 ? 'say' : 'recall';
}

/** The next exercise, or null when every item has had its questions. */
export function nextExercise(s: Session): Exercise | null {
  if (s.current) return s.current;

  const items = s.tracks.filter((t) => !t.isPhrase);
  const itemsStarted = items.every((t) => answered(t) > 0);
  // Only the next line of the conversation can be asked.
  const nextLine = s.tracks.find((t) => t.isLine && unfinished(t));
  const candidates = s.tracks.filter((t) => unfinished(t) && (!t.isPhrase || itemsStarted) && (!t.isLine || t === nextLine));
  if (candidates.length === 0) return null;

  const notLast = candidates.filter((t) => t.id !== s.lastItemId);
  const pool = notLast.length > 0 ? notLast : candidates;
  const ready = pool.filter((t) => t.availableAt <= s.step);

  let pick: Track;
  if (ready.length > 0) {
    pick = [...ready].sort((a, b) => answered(a) - answered(b) || s.tracks.indexOf(a) - s.tracks.indexOf(b))[0];
  } else {
    // Everything is cooling down: take whichever is free soonest rather than stall.
    pick = [...pool].sort((a, b) => a.availableAt - b.availableAt || s.tracks.indexOf(a) - s.tracks.indexOf(b))[0];
  }
  return { kind: kindFor(pick), itemId: pick.id };
}

/** Record the result of an exercise. Returns a new session. */
export function recordOutcome(s: Session, ex: Exercise, outcome: Outcome, tonesOnly = false): Session {
  if (outcome === 'retry') return { ...s, current: ex };

  const tracks = s.tracks.map((t) => {
    if (t.id !== ex.itemId) return t;
    const n: Track = { ...t, availableAt: s.step + GAP_AFTER_ANSWER };
    if (outcome === 'correct') {
      n.correct += 1;
      if (tonesOnly) n.tonesOnly += 1;
    } else {
      n.wrong += 1;
    }
    // The last question (from memory) decides: learned, or flagged for Daily review.
    n.status = answered(n) < needed(n) ? 'learning' : outcome === 'correct' ? 'done' : 'struggling';
    return n;
  });
  return { ...s, tracks, step: s.step + 1, lastItemId: ex.itemId, current: null };
}

export function sessionSummary(s: Session): { done: string[]; struggling: string[]; tonesOnly: string[] } {
  const items = s.tracks.filter((t) => !t.isPhrase);
  return {
    done: items.filter((t) => t.status === 'done').map((t) => t.id),
    struggling: items.filter((t) => t.status === 'struggling').map((t) => t.id),
    tonesOnly: items.filter((t) => t.tonesOnly > 0).map((t) => t.id),
  };
}

/** Progress: items finished out of all items, and questions answered out of all questions, so the bar moves every time. */
export function sessionProgress(s: Session): { finished: number; total: number; answered: number; needed: number } {
  const words = s.tracks.filter((t) => !t.isPhrase);
  // Conversation practice has no words: count its lines instead.
  const items = words.length > 0 ? words : s.tracks.filter((t) => t.isLine);
  return {
    finished: items.filter((t) => !unfinished(t)).length,
    total: items.length,
    answered: items.reduce((a, t) => a + Math.min(answered(t), needed(t)), 0),
    needed: items.reduce((a, t) => a + needed(t), 0),
  };
}
