import type { Language } from '../types';
import { getStages, type CourseStage, type CourseUnit, type Story } from '../content/course';
import { isStageTestUnlocked, isStageUnlocked, isUnitDone, type Progress } from '../state/progress';

/** The one thing to do next on the Learn tab (UX review §1.2). */
export type UpNext =
  | { kind: 'continue'; unit: CourseUnit; stage: CourseStage }
  | { kind: 'lesson'; unit: CourseUnit; stage: CourseStage }
  | { kind: 'story'; story: Story; stage: CourseStage }
  | { kind: 'test'; stage: CourseStage }
  | { kind: 'done' };

/**
 * A lesson in progress first; else, in the earliest open stage not yet passed: its next lesson,
 * then its stories, then its test. `inProgress`: unit ids with a saved, unfinished session.
 */
export function upNext(lang: Language, progress: Progress, inProgress: string[]): UpNext {
  const stages = getStages(lang);
  for (const stage of stages) {
    const unit = stage.units.find((u) => inProgress.includes(u.id) && !isUnitDone(progress, u.id));
    if (unit && isStageUnlocked(progress, stage.stage)) return { kind: 'continue', unit, stage };
  }
  for (const stage of stages) {
    if (!isStageUnlocked(progress, stage.stage)) break;
    if (progress.tests[stage.stage]?.passed) continue;
    const next = stage.units.find((u) => !isUnitDone(progress, u.id));
    if (next) return { kind: 'lesson', unit: next, stage };
    const story = stage.stories.find((s) => !progress.stories[s.id]);
    if (story) return { kind: 'story', story, stage };
    if (isStageTestUnlocked(progress, stage)) return { kind: 'test', stage };
  }
  return { kind: 'done' };
}

/** Words and phrases of finished lessons. */
export function wordsLearned(lang: Language, progress: Progress): number {
  return getStages(lang).flatMap((s) => s.units)
    .filter((u) => isUnitDone(progress, u.id))
    .reduce((n, u) => n + u.items.length + u.phrases.length, 0);
}

/** The lesson after this one in its stage, if any. */
export function unitAfter(unit: CourseUnit): CourseUnit | null {
  const stage = getStages(unit.lang).find((s) => s.units.some((u) => u.id === unit.id));
  if (!stage) return null;
  return stage.units[stage.units.findIndex((u) => u.id === unit.id) + 1] ?? null;
}
