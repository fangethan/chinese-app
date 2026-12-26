import { createSession, nextExercise, recordOutcome, sessionSummary, type Exercise, type Session } from '../../src/lessons/session';
import type { CourseUnit } from '../../src/content/course';
import type { PracticeItem } from '../../src/content/types';

const item = (id: string): PracticeItem => ({ id, lang: 'mandarin', text: id, english: id, syllables: [], spoken: [] });
const unit = (n: number, phrases = 0): CourseUnit => ({
  id: 'u', lang: 'mandarin', stage: 0, index: 0, title: 't', goal: 'g',
  items: Array.from({ length: n }, (_, i) => item(`i${i}`)),
  phrases: Array.from({ length: phrases }, (_, i) => item(`p${i}`)), dialogue: [],
});

/** Seeded PRNG so runs are repeatable. */
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}

function run(s: Session, decide: (ex: Exercise, n: number) => 'correct' | 'wrong' | 'retry', max = 500) {
  const log: Exercise[] = [];
  for (let n = 0; n < max; n++) {
    const ex = nextExercise(s);
    if (!ex) return { s, log, finished: true };
    log.push(ex);
    s = recordOutcome(s, ex, decide(ex, n));
  }
  return { s, log, finished: false };
}

test('a word takes two questions: Say it (you meet it), then Recall it from memory', () => {
  const { log, finished, s } = run(createSession(unit(3), rng(2)), () => 'correct');
  expect(finished).toBe(true);
  expect(log).toHaveLength(6);
  for (const id of ['i0', 'i1', 'i2']) {
    expect(log.filter((e) => e.itemId === id).map((e) => e.kind)).toEqual(['say', 'recall']);
  }
  expect(sessionSummary(s).done.sort()).toEqual(['i0', 'i1', 'i2']);
});

test('a word got wrong comes back as the same question', () => {
  let wrongOnce = true;
  const { log } = run(createSession(unit(3), rng(2)), (ex) => {
    if (ex.itemId === 'i1' && ex.kind === 'recall' && wrongOnce) { wrongOnce = false; return 'wrong'; }
    return 'correct';
  });
  expect(log.filter((e) => e.itemId === 'i1').map((e) => e.kind)).toEqual(['say', 'recall', 'recall']);
});

test('never the same item twice in a row while another unfinished item exists (random outcomes)', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = rng(seed);
    const { log, finished } = run(createSession(unit(5, 1), rng(seed)), () => (r() < 0.35 ? 'wrong' : 'correct'));
    expect(finished).toBe(true);
    for (let i = 1; i < log.length; i++) {
      if (log[i].itemId === log[i - 1].itemId) {
        // allowed only when it was the last unfinished item
        const rest = new Set(log.slice(i).map((e) => e.itemId));
        expect(rest.size).toBe(1);
      }
    }
  }
});

test('after a correct attempt, at least 2 other exercises come before the same item again (when 3+ items remain)', () => {
  const { log } = run(createSession(unit(5), rng(4)), () => 'correct');
  for (let i = 0; i < log.length; i++) {
    const next = log.slice(i + 1).findIndex((e) => e.itemId === log[i].itemId);
    if (next >= 0) expect(next).toBeGreaterThanOrEqual(2);
  }
});

test('a wrong attempt brings the item back 2-3 exercises later', () => {
  let s = createSession(unit(5), rng(5));
  for (let i = 0; i < 5; i++) s = recordOutcome(s, nextExercise(s)!, 'correct'); // every word said once
  const ex = nextExercise(s)!;
  s = recordOutcome(s, ex, 'wrong');
  const after: Exercise[] = [];
  for (let i = 0; i < 4; i++) { const e = nextExercise(s)!; after.push(e); s = recordOutcome(s, e, 'correct'); }
  const at = after.findIndex((e) => e.itemId === ex.itemId);
  expect(at === 1 || at === 2).toBe(true); // 2nd or 3rd exercise after
});

test('retry repeats the same exercise and changes nothing else', () => {
  let s = createSession(unit(3), rng(6));
  const ex = nextExercise(s)!;
  s = recordOutcome(s, ex, 'retry');
  expect(nextExercise(s)).toEqual(ex);
});

test('4 wrong spoken attempts mark an item struggling; it stops being scheduled and the unit can finish', () => {
  const { s, log, finished } = run(createSession(unit(3), rng(7)), (ex) => (ex.itemId === 'i1' ? 'wrong' : 'correct'));
  expect(finished).toBe(true);
  expect(log.filter((e) => e.itemId === 'i1')).toHaveLength(4);
  expect(sessionSummary(s).struggling).toEqual(['i1']);
});

test('phrases get one Shadow it once every item has a correct attempt', () => {
  const { log } = run(createSession(unit(3, 2), rng(8)), () => 'correct');
  const shadows = log.filter((e) => e.kind === 'shadow');
  expect(shadows.map((e) => e.itemId).sort()).toEqual(['p0', 'p1']);
  const firstShadow = log.findIndex((e) => e.kind === 'shadow');
  for (const id of ['i0', 'i1', 'i2']) {
    expect(log.slice(0, firstShadow).some((e) => e.itemId === id && e.kind === 'say')).toBe(true);
  }
});

test('tones-only passes are counted and reported', () => {
  let s = createSession(unit(1), rng(9));
  const ex = nextExercise(s)!;
  s = recordOutcome(s, ex, 'correct', true);
  expect(sessionSummary(s).tonesOnly).toEqual(['i0']);
});

describe('Use it (dialogue)', () => {
  const withDialogue = (n: number): CourseUnit => ({
    ...unit(n),
    dialogue: [
      { speaker: 'them', item: item('d1') },
      { speaker: 'you', item: item('d2') },
      { speaker: 'them', item: item('d3') },
      { speaker: 'you', item: item('d4') },
    ],
  });

  test('each "you" line is said once, in conversation order, after every item has a correct attempt', () => {
    const { log, finished } = run(createSession(withDialogue(3), rng(5)), () => 'correct');
    expect(finished).toBe(true);
    const uses = log.map((e, i) => ({ e, i })).filter(({ e }) => e.kind === 'use');
    expect(uses.map(({ e }) => e.itemId)).toEqual(['d2', 'd4']);
    const firstUse = uses[0].i;
    for (const id of ['i0', 'i1', 'i2']) {
      const firstSpoken = log.findIndex((e) => e.itemId === id);
      expect(firstSpoken).toBeLessThan(firstUse);
    }
    expect(log.some((e) => e.itemId === 'd1' || e.itemId === 'd3')).toBe(false);
  });

  test('a wrong line comes back, and the next line waits for it', () => {
    let wrongOnce = true;
    const { log, finished } = run(createSession(withDialogue(3), rng(6)), (ex) => {
      if (ex.itemId === 'd2' && wrongOnce) { wrongOnce = false; return 'wrong'; }
      return 'correct';
    });
    expect(finished).toBe(true);
    const lines = log.filter((e) => e.kind === 'use').map((e) => e.itemId);
    expect(lines).toEqual(['d2', 'd2', 'd4']);
  });

  test('summary and progress count items only', () => {
    const { s } = run(createSession(withDialogue(3), rng(7)), () => 'correct');
    expect(sessionSummary(s).done).toEqual(['i0', 'i1', 'i2']);
  });
});
