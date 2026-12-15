import { englishVocabulary, exactEnglish, searchEnglish, type DictEntry } from './dictionary';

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

/** Everyday ordering and request phrases the dictionary doesn't gloss as such. */
const PHRASES: Record<string, DictEntry> = Object.fromEntries(([
  [['may i get', 'can i get', 'can i have', 'could i get', 'could i have', 'may i have', 'i would like', "i'd like", 'i want', 'i will have', "i'll have"], '我要', '我要', 'wo3 yao4', 'I want; I\'ll have'],
  [['less ice', 'little ice', 'light ice'], '少冰', '少冰', 'shao3 bing1', 'less ice'],
  [['no ice', 'without ice'], '去冰', '去冰', 'qu4 bing1', 'no ice'],
  [['less sugar', 'less sweet', 'light sugar'], '少糖', '少糖', 'shao3 tang2', 'less sugar'],
  [['half sugar', 'half sweet'], '半糖', '半糖', 'ban4 tang2', 'half sugar'],
  [['no sugar', 'sugar free', 'without sugar'], '无糖', '無糖', 'wu2 tang2', 'no sugar'],
  [['to go', 'take away', 'takeaway', 'take out'], '打包', '打包', 'da3 bao1', 'to go; take away'],
  [['how much', 'how much is it', 'how much is this'], '多少钱', '多少錢', 'duo1 shao5 qian2', 'how much (money)?'],
  [["don't", 'do not', "doesn't", 'does not'], '不', '不', 'bu4', 'not; don\'t'],
  [["didn't", 'did not'], '没', '沒', 'mei2', 'didn\'t'],
  [["isn't", "aren't"], '不是', '不是', 'bu4 shi4', 'is not'],
  [["can't", 'cannot', 'can not'], '不能', '不能', 'bu4 neng2', 'can\'t'],
  [["won't", 'will not'], '不会', '不會', 'bu4 hui4', 'won\'t'],
  [['pay', 'pay for'], '付钱', '付錢', 'fu4 qian2', 'pay'],
] as [string[], string, string, string, string][]).flatMap(([keys, simplified, traditional, pinyin, english]) =>
  keys.map((k) => [k, { simplified, traditional, pinyin, english: [english] }])));

/** Little words that carry no meaning on their own in an order or question. */
const SKIP = new Set(['a', 'an', 'the', 'and', 'of', 'with', 'some', 'for', 'to', 'is', 'are', 'be', 'at', 'in', 'on', 'my', 'me', 'it', 'please', 'pls', 'plz', 'thanks', 'thx']);

const MAX_PHRASE = 4;

export function breakDownEnglish(text: string): EnglishPiece[] {
  // The iPhone keyboard types curly apostrophes: "don’t" must stay one word, not "don" + "t".
  const ws = text.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean);
  const out: EnglishPiece[] = [];
  let i = 0;
  while (i < ws.length) {
    let done = false;
    // Longest phrase first: built-in phrases, then dictionary meanings of 2+ words.
    for (let n = Math.min(MAX_PHRASE, ws.length - i); n >= 2 && !done; n--) {
      const p = ws.slice(i, i + n).join(' ');
      const entry = PHRASES[p] ?? exactEnglish(p);
      if (entry) { out.push({ english: p, entry }); i += n; done = true; }
    }
    if (done) continue;
    const w = ws[i++];
    if (SKIP.has(w)) continue;
    const entry = PHRASES[w] ?? searchEnglish(w, 1)[0] ?? null;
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
 * A dictionary word one typo away, preferring the same first letter and length. Only one: two letters away is
 * often a different word or a name ("Hainanese" isn't "Taiwanese"), and the iPhone's autocorrect catches the rest.
 */
export function suggestSpelling(word: string): string | null {
  const w = word.toLowerCase();
  // Short words have too many lookalikes (a brand like "molly" isn't "moldy"): only suggest for 6+ letters.
  if (w.length < 6) return null;
  vocab ??= englishVocabulary();
  if (vocab.has(w)) return null;
  const max = 1;
  let best: { word: string; score: number } | null = null;
  for (const [cand, uses] of vocab) {
    const d = distance(w, cand, max);
    if (d > max) continue;
    const score = d * 10 - (cand[0] === w[0] ? 4 : 0) - (cand.length === w.length ? 3 : 0) - Math.log1p(uses);
    if (!best || score < best.score) best = { word: cand, score };
  }
  return best?.word ?? null;
}
