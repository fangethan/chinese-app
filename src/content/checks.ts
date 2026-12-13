import type { Language } from '../types';
import { getStages } from './course';

/** One course line as the sentence checks see it (design 2026-12-14). Accepted answers have no English. */
export type CheckLine = { id: string; text: string; english?: string };

/** Every line the course teaches: words, phrases, conversation lines and their accepted answers, story lines. */
export function courseLines(lang: Language): CheckLine[] {
  const out = new Map<string, CheckLine>();
  const add = (id: string, text: string, english?: string) => {
    if (!out.has(id)) out.set(id, english === undefined ? { id, text } : { id, text, english });
  };
  for (const stage of getStages(lang)) {
    for (const u of stage.units) {
      for (const it of [...u.items, ...u.phrases]) add(it.id, it.text, it.english);
      for (const l of u.dialogue) {
        add(l.item.id, l.item.text, l.item.english);
        l.answers?.forEach((a, i) => add(`${l.item.id}-a${i + 1}`, a.text));
      }
    }
    for (const st of stage.stories) {
      for (const s of st.sentences) add(s.id, s.text, s.english);
      for (const q of st.questions) {
        add(q.item.id, q.item.text, q.item.english);
        q.answers.forEach((a, i) => add(`${q.item.id}-a${i + 1}`, a.text));
      }
    }
  }
  return [...out.values()];
}

const STOP = new Set(('a an the i me my you your he him his she her it its we us our they them their this that these those ' +
  'is am are was were be been do does did to of in on at for with and or but so not no yes very too please ' +
  "what who where when why how can could would will shall should may might must d ll m re s ve t").split(' '));

const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, '') || w;

const contentWords = (english: string) => new Set(english.toLowerCase().replace(/n[’']t\b/g, ' not').replace(/[’']/g, ' ').replace(/[^a-z0-9 ]+/g, ' ')
  .split(/\s+/).filter((w) => w && !STOP.has(w)).map(stem));

const NEGATION = /\b(not|no|never|none|nothing|nobody)\b|n[’']t\b/i;

/**
 * Whether Apple's back-translation and the lesson's English agree: both or neither say "not", and they share a
 * content word (or either has none). A dropped or added "not" is the most harmful slip, so it always disagrees.
 */
export function meaningAgrees(apple: string, ours: string): boolean {
  if (NEGATION.test(apple) !== NEGATION.test(ours)) return false;
  const a = contentWords(apple);
  const b = contentWords(ours);
  if (a.size === 0 || b.size === 0) return true;
  return [...b].some((w) => a.has(w));
}
