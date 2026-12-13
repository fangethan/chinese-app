import type { Language } from '../types';
import { getScenarios, getStages, type CourseUnit } from './course';

/** One course line as the sentence checks see it (design 2026-12-14). Accepted answers have no English. */
export type CheckLine = { id: string; text: string; english?: string };

/** Every line the course teaches: words, phrases, conversation lines and their accepted answers, story lines, scenarios. */
export function courseLines(lang: Language): CheckLine[] {
  const out = new Map<string, CheckLine>();
  const add = (id: string, text: string, english?: string) => {
    if (!out.has(id)) out.set(id, english === undefined ? { id, text } : { id, text, english });
  };
  const addUnit = (u: CourseUnit) => {
    for (const it of [...u.items, ...u.phrases]) add(it.id, it.text, it.english);
    for (const l of u.dialogue) {
      add(l.item.id, l.item.text, l.item.english);
      l.answers?.forEach((a, i) => add(`${l.item.id}-a${i + 1}`, a.text));
    }
  };
  for (const stage of getStages(lang)) {
    stage.units.forEach(addUnit);
    for (const st of stage.stories) {
      for (const s of st.sentences) add(s.id, s.text, s.english);
      for (const q of st.questions) {
        add(q.item.id, q.item.text, q.item.english);
        q.answers.forEach((a, i) => add(`${q.item.id}-a${i + 1}`, a.text));
      }
    }
  }
  getScenarios(lang).forEach(addUnit);
  return [...out.values()];
}
