import { EVERYDAY_ANSWERS } from './coreWords';
import { capitalisedNames, englishVocabulary, exactEnglish, searchEnglish, type DictEntry } from './dictionary';

/**
 * Any English the user types, broken into the phrases that matter, each with its Chinese (works offline;
 * Apple's translator adds the full sentence when it's downloaded). "May I get a peach oolong less ice" →
 * may i get = 我要 · peach = 桃 · oolong = 乌龙 · less ice = 少冰.
 */
export interface EnglishPiece {
  /** The English it stands for (the corrected spelling when suggested). */
  english: string;
  /** What was typed, when a spelling was suggested. */
  typed?: string;
  entry: DictEntry | null;
  suggested?: boolean;
}

/** Little words that carry no meaning on their own in an order or question. */
const SKIP = new Set(['a', 'an', 'the', 'and', 'of', 'with', 'some', 'for', 'to', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'at', 'in', 'on', 'by', 'my', 'me', 'it', "it's", 'its', 'please', 'pls', 'plz', 'thanks', 'thx', 'yo', 'lol']);

const MAX_PHRASE = 4;

const HELPERS = new Set(['do', 'does', 'did', 'have', 'has']);
const SUBJECTS = new Set(['i', 'you', 'u', 'he', 'she', 'it', 'we', 'they', 'this', 'that', 'the', 'your']);
/** What comes before a real "do" or "have": "I did it", "let's do it", "can you do that". */
const BEFORE_VERB = new Set([...SUBJECTS, 'to', 'can', "can't", 'will', "don't", "let's", 'just', 'please']);
/** "Do" isn't 做 in "do you know" or "how long did it take", nor "have" 有 in "have you been". */
const onlyAsks = (word: string, i: number, all: string[]) => HELPERS.has(word) && SUBJECTS.has(all[i + 1]) && !BEFORE_VERB.has(all[i - 1]);

/**
 * The meaningful words typed (3+ letters, no filler), lowercase: what a word card's meaning may match. Not "like" and
 * "your", which 同 "and" and 高 "tall" can also mean.
 */
export function meaningWords(english: string): string[] {
  return (english.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !SKIP.has(w) && w !== 'like' && w !== 'your');
}

export function breakDownEnglish(text: string): EnglishPiece[] {
  // The iPhone keyboard types curly apostrophes: "don’t" must stay one word, not "don" + "t".
  const ws = text.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean)
    .filter((w, i, all) => !onlyAsks(w, i, all));
  const out: EnglishPiece[] = [];
  let i = 0;
  while (i < ws.length) {
    let done = false;
    // Longest phrase first.
    for (let n = Math.min(MAX_PHRASE, ws.length - i); n >= 2 && !done; n--) {
      const p = ws.slice(i, i + n).join(' ');
      // The dictionary's "(paid) for work" and "a week (in Islam)" aren't what "for work" and "a week" mean here.
      const filler = (SKIP.has(ws[i]) || SKIP.has(ws[i + n - 1])) && !EVERYDAY_ANSWERS.has(p);
      const entry = filler ? null : exactEnglish(p);
      if (entry) { out.push({ english: p, entry }); i += n; done = true; }
    }
    if (done) continue;
    const w = ws[i++];
    if (SKIP.has(w)) continue;
    // "So" is 很 in "so tired", 所以 in "so I left".
    const entry = searchEnglish(w === 'so' && ws[i] && !SUBJECTS.has(ws[i]) ? 'very' : w, 1)[0] ?? null;
    if (entry) { out.push({ english: w, entry }); continue; }
    const fix = suggestSpelling(w);
    const fixed = fix ? searchEnglish(fix, 1)[0] ?? null : null;
    out.push(fixed ? { english: fix!, typed: w, entry: fixed, suggested: true } : { english: w, entry: null });
  }
  return out;
}

let vocab: Map<string, number> | null = null;

function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * The search with names capitalised the way the dictionary writes them ("hainanese" → "Hainanese"). Apple's
 * translator reads a lowercase name as an unknown word and spells it out by sound (海纳斯 for "hainanese").
 */
export function properCase(text: string): string {
  const names = capitalisedNames();
  return text.replace(/[A-Za-z]+/g, (w) => (w === w.toLowerCase() ? names.get(w) ?? w : w));
}

/**
 * The whole search with misspelled words fixed, for a "Did you mean" the person taps (so it may look further
 * than the automatic one-letter fix: "Hanaineese" → "Hainanese"); null when every word is known.
 */
export function didYouMean(text: string): string | null {
  let changed = false;
  const fixed = text.replace(/[A-Za-z]+/g, (w) => {
    const fix = suggestSpelling(w, w.length >= 9 ? 3 : 2);
    if (!fix) return w;
    changed = true;
    return w[0] === w[0].toUpperCase() ? fix[0].toUpperCase() + fix.slice(1) : fix;
  });
  return changed ? properCase(fixed) : null;
}

/** How many letters two words have in common, counting repeats ("hanaineese" and "hainanese": 9). */
function sharedLetters(a: string, b: string): number {
  const left = new Map<string, number>();
  for (const c of a) left.set(c, (left.get(c) ?? 0) + 1);
  let n = 0;
  for (const c of b) if ((left.get(c) ?? 0) > 0) { left.set(c, left.get(c)! - 1); n++; }
  return n;
}

/**
 * A dictionary word up to `max` typos away, preferring the same first letter and length. The automatic fix uses
 * one: further away is often a different word or a name, so only "Did you mean" (which the person taps) looks further.
 */
export function suggestSpelling(word: string, max = 1): string | null {
  const w = word.toLowerCase();
  // Short words have too many lookalikes (a brand like "molly" isn't "moldy"): only suggest for 6+ letters.
  if (w.length < 6) return null;
  vocab ??= englishVocabulary();
  if (vocab.has(w)) return null;
  let best: { word: string; score: number } | null = null;
  for (const [cand, uses] of vocab) {
    if (w === `un${cand}`) continue; // "uninjured" is the opposite, not a typo
    const d = distance(w, cand, max);
    if (d > max) continue;
    // Ties go to the word made of the same letters ("hanaineese" is "hainanese", not "hunanese").
    const score = d * 10 - (cand[0] === w[0] ? 4 : 0) - (cand.length === w.length ? 3 : 0) - 2 * sharedLetters(w, cand) - Math.log1p(uses);
    if (!best || score < best.score) best = { word: cand, score };
  }
  return best?.word ?? null;
}
