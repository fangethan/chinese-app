import type { Language } from '../types';
import { getScenarios, getStages, type CourseUnit } from './course';
import { lookupChinese, segment, toSimplified as simplified } from '../lookup/dictionary';

/**
 * One course line as the sentence checks see it (design 2026-12-14). Accepted answers have no English;
 * `word`: a vocabulary item, checked by the dictionaries and back-translation but not the sentence review.
 * `open`: an open turn, whose English says what to do ("Say where you're from."), not what the line means.
 */
export type CheckLine = { id: string; text: string; english?: string; word?: boolean; open?: boolean };

/** Every line the course teaches: words, phrases, conversation lines and their accepted answers, story lines, scenarios. */
export function courseLines(lang: Language): CheckLine[] {
  const out = new Map<string, CheckLine>();
  const add = (id: string, text: string, english?: string, kind?: { word?: boolean; open?: boolean }) => {
    if (!out.has(id)) out.set(id, { id, text, ...(english === undefined ? {} : { english }), ...kind });
  };
  const addUnit = (u: CourseUnit) => {
    for (const it of u.items) add(it.id, it.text, it.english, { word: true });
    for (const it of u.phrases) add(it.id, it.text, it.english);
    for (const l of u.dialogue) {
      add(l.item.id, l.item.text, l.item.english, l.answers && { open: true });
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

// Only a plural s is trimmed, and only from longer words ("things" is "thing"; "news" isn't "new"). Trimming more
// (ing, ed) made different words match ("evening" and "even"); a missed match only costs a ruling.
const stem = (w: string) => (w.length > 4 ? w.replace(/s$/, '') : w);

const contentWords = (english: string) => new Set(english.toLowerCase().replace(/n[’']t\b/g, ' not').replace(/[’']/g, ' ').replace(/[^a-z0-9 ]+/g, ' ')
  .split(/\s+/).filter((w) => w && !STOP.has(w)).map(stem));

const NEGATION = /\b(not|no|never|none|nothing|nobody)\b|n[’']t\b/i;

/**
 * Whether the back-translation and the lesson's English agree: both or neither say "not", and they share a
 * content word (or either has none). A dropped or added "not" is the most harmful slip, so it always disagrees.
 */
export function meaningAgrees(back: string, ours: string): boolean {
  if (NEGATION.test(back) !== NEGATION.test(ours)) return false;
  const a = contentWords(back);
  const b = contentWords(ours);
  if (a.size === 0 || b.size === 0) return true;
  return [...b].some((w) => a.has(w));
}

type Results<T> = Record<string, { text: string } & T>;

/**
 * The sentence-check gate: why each line fails, as "<id>: <reason>". A line passes when Tencent's back-translation
 * of its current text agrees with its English (or a person wrote it on Tatoeba, or `confirms` — the dictionary
 * meaning — agrees, or a ruling explains the difference), and every non-word line has a review verdict
 * ("ok" or "ruling: …") for its current text.
 */
export function sentenceCheckFailures(
  lines: CheckLine[], tencent: Results<{ tencent: string }>, human: Results<{ tatoeba: number; english?: string[] }>, review: Results<{ verdict: string }>,
  confirms: (l: CheckLine) => boolean,
): string[] {
  const out: string[] = [];
  for (const l of lines) {
    const back = tencent[l.id]?.text === l.text ? tencent[l.id].tencent : undefined;
    const r = review[l.id]?.text === l.text ? review[l.id] : undefined;
    const ruled = !!r?.verdict.startsWith('ruling: ');
    if (l.english !== undefined && !l.open) {
      if (back === undefined) out.push(`${l.id}: not back-translated (${l.text})`);
      else if (!meaningAgrees(back, l.english) && human[l.id]?.text !== l.text && !ruled && !confirms(l)) {
        out.push(`${l.id}: meaning differs: ${l.text} = "${l.english}", Tencent says "${back}"`);
      }
    }
    if (!l.word && !(r && (r.verdict === 'ok' || ruled))) out.push(`${l.id}: not reviewed (${l.text})`);
  }
  return out;
}

const HAN = /\p{Script=Han}/u;

/**
 * Vocabulary items that aren't made of CC-CEDICT / CC-Canto words, e.g. a wrong or mistyped character.
 * Phrases like 喝水 pass as 喝 + 水. Needs loadDictionary() first.
 */
export function notDictionaryWords(lines: CheckLine[]): string[] {
  return lines.filter((l) => l.word).flatMap((l) => {
    const unknown = segment(l.text).filter((p) => !p.entry && HAN.test(p.word)).map((p) => p.word);
    return unknown.length ? [`${l.id}: ${l.text} is not made of dictionary words (${unknown.join('')})`] : [];
  });
}

/** Whether a dictionary meaning of the word agrees with its English (a second opinion beside Tencent's). */
export function dictionaryAgrees(l: CheckLine): boolean {
  return !!l.english && lookupChinese(l.text).some((e) => e.english.some((g) => meaningAgrees(g, l.english!)));
}

/**
 * Register check: Cantonese sentence lines written exactly like their Mandarin counterpart (same unit, same
 * place). Often fine (三點半), but it can mean Standard Written Chinese read aloud instead of spoken Cantonese,
 * so each needs a ruling in the review. Lines pair by id: c2-u1-d3 ↔ m2-u1-d3.
 */
export function sameAsMandarin(mandarin: CheckLine[], cantonese: CheckLine[]): string[] {
  const m = new Map(mandarin.map((l) => [l.id, l.text]));
  return cantonese
    .filter((l) => !l.word && l.english !== undefined && [...l.text].length > 1)
    .filter((l) => { const twin = m.get(`m${l.id.slice(1)}`); return !!twin && simplified(twin) === simplified(l.text); })
    .map((l) => l.id);
}
