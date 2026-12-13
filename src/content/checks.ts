import type { Language } from '../types';
import { getScenarios, getStages, type CourseUnit } from './course';

/**
 * One course line as the sentence checks see it (design 2026-12-14). Accepted answers have no English;
 * `word`: a vocabulary item, checked by the dictionaries and back-translation but not the sentence review.
 */
export type CheckLine = { id: string; text: string; english?: string; word?: boolean };

/** Every line the course teaches: words, phrases, conversation lines and their accepted answers, story lines, scenarios. */
export function courseLines(lang: Language): CheckLine[] {
  const out = new Map<string, CheckLine>();
  const add = (id: string, text: string, english?: string, word?: boolean) => {
    if (!out.has(id)) out.set(id, { id, text, ...(english === undefined ? {} : { english }), ...(word ? { word } : {}) });
  };
  const addUnit = (u: CourseUnit) => {
    for (const it of u.items) add(it.id, it.text, it.english, true);
    for (const it of u.phrases) add(it.id, it.text, it.english);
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

type Results<T> = Record<string, { text: string } & T>;

/**
 * The sentence-check gate: why each line fails, as "<id>: <reason>". A line passes when Apple's back-translation
 * of its current text agrees with its English (or a person wrote it on Tatoeba, or a ruling explains the
 * difference), and every non-word line has a review verdict ("ok" or "ruling: …") for its current text.
 */
export function sentenceCheckFailures(
  lines: CheckLine[], apple: Results<{ apple: string }>, human: Results<{ tatoeba: number }>, review: Results<{ verdict: string }>,
): string[] {
  const out: string[] = [];
  for (const l of lines) {
    const a = apple[l.id]?.text === l.text ? apple[l.id] : undefined;
    const r = review[l.id]?.text === l.text ? review[l.id] : undefined;
    const ruled = !!r?.verdict.startsWith('ruling: ');
    if (l.english !== undefined) {
      if (!a) out.push(`${l.id}: not back-translated (${l.text})`);
      else if (!meaningAgrees(a.apple, l.english) && human[l.id]?.text !== l.text && !ruled) {
        out.push(`${l.id}: meaning differs: ${l.text} = "${l.english}", Apple says "${a.apple}"`);
      }
    }
    if (!l.word && !(r && (r.verdict === 'ok' || ruled))) out.push(`${l.id}: not reviewed (${l.text})`);
  }
  return out;
}
