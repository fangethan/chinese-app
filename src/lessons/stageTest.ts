import type { CourseStage } from '../content/course';
import type { Exercise, Outcome } from './session';

const TEST_PER_KIND = 10;

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Stage test: up to 10 Hear it + 10 Say it on distinct items, alternating (design §7g). */
export function buildStageTest(stage: CourseStage, rand: () => number = Math.random): Exercise[] {
  const ids = stage.units.flatMap((u) => u.items.map((i) => i.id));
  const hear = shuffle(ids, rand).slice(0, TEST_PER_KIND);
  const say = shuffle(ids, rand).slice(0, TEST_PER_KIND);
  const out: Exercise[] = [];
  for (let i = 0; i < Math.max(hear.length, say.length); i++) {
    if (hear[i]) out.push({ kind: 'tone-id', itemId: hear[i] });
    if (say[i]) out.push({ kind: 'say', itemId: say[i] });
  }
  return out;
}

export const scoreTest = (results: Outcome[]): number =>
  results.length === 0 ? 0 : Math.round((results.filter((r) => r === 'correct').length / results.length) * 100);

/** Items checked per placement tag when a unit has fewer tags than items. */
const ITEMS_PER_TAG = 2;

/**
 * Cantonese placement: a Say it for items covering each unit's placement tags.
 * A unit with one tag per item checks every item; otherwise each tag is checked on up to 2 items.
 */
export function placementPlan(stage: CourseStage): { exercises: Exercise[]; tagOf: Record<string, string> } {
  const exercises: Exercise[] = [];
  const tagOf: Record<string, string> = {};
  for (const u of stage.units) {
    const tags = u.placementTags ?? [];
    tags.forEach((tag, k) => {
      const mine = u.items.filter((_, i) => i % tags.length === k).slice(0, ITEMS_PER_TAG);
      for (const it of mine) {
        exercises.push({ kind: 'say', itemId: it.id });
        tagOf[it.id] = tag;
      }
    });
  }
  return { exercises, tagOf };
}

/** Units whose every placement tag was passed. */
export function fastTrackFrom(stage: CourseStage, passedTags: string[]): string[] {
  return stage.units
    .filter((u) => (u.placementTags?.length ?? 0) > 0 && u.placementTags!.every((t) => passedTags.includes(t)))
    .map((u) => u.id);
}
