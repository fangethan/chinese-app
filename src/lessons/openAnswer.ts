import type { Language } from '../types';
import type { PracticeItem } from '../content/types';
import { buildItems, type Raw } from '../content/practice';
import { cleanTranscript, sameChar } from '../feedback/transcript';

/** An accepted-answer pattern: `{slot}` is replaced by each word in that slot's list (design §7k). */
/** `spoken`: tones as said, when the automatic tone changes get it wrong (as content `spoken`). */
export interface AnswerPattern { text: string; roman: string; spoken?: string }
export type Slots = Record<string, Raw[]>;

const SLOT = /\{(\w+)\}/g;

/** Every accepted answer the patterns allow, as checked items (ids `${lineId}~1`, `~2`, …). */
export function expandAnswers(lang: Language, lineId: string, patterns: AnswerPattern[], slots: Slots): PracticeItem[] {
  type Combo = { text: string; roman: string; spoken?: string };
  const out: Combo[] = [];
  for (const p of patterns) {
    const names = [...new Set([...p.text.matchAll(SLOT)].map((m) => m[1]))];
    for (const n of names) if (!slots[n]) throw new Error(`Content ${lineId}: unknown slot {${n}}`);
    let combos: Combo[] = [{ text: p.text, roman: p.roman, spoken: p.spoken }];
    for (const n of names) {
      combos = combos.flatMap((c) => slots[n].map((w) => ({
        text: c.text.split(`{${n}}`).join(w.text),
        roman: c.roman.split(`{${n}}`).join(w.roman),
        spoken: c.spoken?.split(`{${n}}`).join(w.spoken ?? w.roman),
      })));
    }
    out.push(...combos);
  }
  const seen = new Set<string>();
  const unique = out.filter((a) => (seen.has(a.text) ? false : (seen.add(a.text), true)));
  return buildItems(lang, unique.map((a, i) => ({ id: `${lineId}~${i + 1}`, text: a.text, roman: a.roman, spoken: a.spoken, english: '' })));
}

export type AnswerMatch =
  | { kind: 'match' | 'attempt'; item: PracticeItem }
  | { kind: 'none'; closest: PracticeItem };

/**
 * Which accepted answer the learner said. Never judges meaning:
 * - match: the transcript is exactly one of the answers (spelling variants allowed);
 * - attempt: one character off an answer of 3+ characters (a mispronounced answer, graded and failed) —
 *   never a guess between answers that mean different things (我有 is not 没有);
 * - none: not an answer the app can check.
 */
export function matchAnswer(transcript: string, answers: PracticeItem[]): AnswerMatch {
  // Digits and the 2→两 rule are handled per answer, the same way the sound check does.
  const heardFor = (a: PracticeItem) => {
    const two = [...a.text].find((c) => c === '两' || c === '兩');
    return [...cleanTranscript(two ? transcript.replace(/(?<![0-9])2(?![0-9])/g, two) : transcript)];
  };
  const same = (a: PracticeItem) => {
    const h = heardFor(a);
    const w = [...a.text];
    return h.length === w.length ? w.filter((c, i) => sameChar(h[i], c)).length : -1;
  };
  for (const a of answers) if (same(a) === [...a.text].length) return { kind: 'match', item: a };
  let best = answers[0];
  let bestScore = -1;
  for (const a of answers) {
    const s = same(a);
    if (s > bestScore) { best = a; bestScore = s; }
  }
  const len = [...best.text].length;
  if (len >= 3 && bestScore === len - 1) return { kind: 'attempt', item: best };
  // Closest for the hint: most characters in common, regardless of length.
  const cleaned = cleanTranscript(transcript);
  const common = (a: PracticeItem) => [...a.text].filter((c) => cleaned.includes(c)).length;
  const closest = [...answers].sort((x, y) => common(y) - common(x))[0];
  return { kind: 'none', closest };
}
