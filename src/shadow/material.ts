import type { Language } from '../types';
import type { PracticeItem } from '../content/types';
import { getStages } from '../content/course';
import { isUnitDone, type Progress } from '../state/progress';

/**
 * What can be shadowed (design §7p): phrases and conversation lines (both speakers) of finished
 * lessons, and sentences of finished stories, in course order, each text once. Stage 0 lessons
 * (sounds) have few phrases, so their words count too.
 */
export function shadowLines(lang: Language, progress: Progress): PracticeItem[] {
  const out: PracticeItem[] = [];
  const seen = new Set<string>();
  const add = (i: PracticeItem) => { if (!seen.has(i.text)) { seen.add(i.text); out.push(i); } };
  for (const stage of getStages(lang)) {
    for (const u of stage.units) {
      if (!isUnitDone(progress, u.id)) continue;
      if (stage.stage === 0) u.items.forEach(add);
      u.phrases.forEach(add);
      u.dialogue.forEach((l) => add(l.item));
    }
    for (const s of stage.stories) if (progress.stories[s.id]) s.sentences.forEach(add);
  }
  return out;
}
