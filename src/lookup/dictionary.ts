import { CORE_WORDS } from './coreWords';

/**
 * Offline Mandarin dictionary (CC-CEDICT, CC BY-SA 4.0) for Look it up (design §7h).
 * Loaded lazily the first time it's needed, then searched in memory.
 */

export interface DictEntry {
  simplified: string;
  traditional: string;
  /** Numbered pinyin, e.g. "zhou1", "kuai4 zi5". */
  pinyin: string;
  english: string[];
}

type Raw = [string, string, string, string];

let entries: DictEntry[] | null = null;
/** English word → entry indexes. */
let byWord = new Map<string, number[]>();
/** Simplified or Traditional headword → entry indexes. */
let byHead = new Map<string, number[]>();
/** How many headwords contain each character (a cheap "how common" signal). */
let charCount = new Map<string, number>();
let maxHead = 1;
let loading: Promise<void> | null = null;

/** Labels that mark a word as rare, old or regional: pushed down the results. */
const RARE = /\((literary|archaic|classical|old|dialect|Tw|obsolete|loanword|onom\.|bound form|coll\.|hon\.|humble|polite|slang|name|idiom|lit\.|fig\.|euphemism|Internet)[^)]*\)/i;

const clean = (g: string) =>
  g.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^to /, '');
const words = (s: string) => clean(s).split(' ').filter((w) => w.length > 0);

function build(raw: Raw[]) {
  entries = raw.map(([simplified, traditional, pinyin, g]) => ({ simplified, traditional, pinyin, english: g.split('/') }));
  byWord = new Map(); byHead = new Map(); charCount = new Map(); maxHead = 1;
  const add = <K>(m: Map<K, number[]>, k: K, i: number) => {
    const list = m.get(k);
    if (!list) m.set(k, [i]); else if (list[list.length - 1] !== i) list.push(i);
  };
  entries.forEach((e, i) => {
    for (const g of e.english) for (const w of words(g)) add(byWord, w, i);
    add(byHead, e.simplified, i);
    if (e.traditional !== e.simplified) add(byHead, e.traditional, i);
    maxHead = Math.max(maxHead, [...e.simplified].length);
    for (const c of new Set(e.simplified)) charCount.set(c, (charCount.get(c) ?? 0) + 1);
  });
}

/** Load once (about a second on a phone). Safe to call repeatedly. */
export function loadDictionary(): Promise<void> {
  if (entries) return Promise.resolve();
  loading ??= new Promise<void>((resolve) => {
    // Lazy: the 10 MB of data is only read when Look it up is first used.
    build(require('../../assets/dict/cedict.json') as Raw[]);
    resolve();
  });
  return loading;
}

export const isDictionaryLoaded = () => entries !== null;

/** Higher for words whose characters appear in many other words (common characters). */
function commonness(e: DictEntry): number {
  const cs = [...e.simplified];
  return cs.reduce((n, c) => n + Math.log1p(charCount.get(c) ?? 0), 0) / cs.length;
}

function score(e: DictEntry, q: string, qWords: string[]): number {
  let best = -Infinity;
  // "I; me; my" is three meanings: match each on its own.
  const senses = e.english.flatMap((g, i) => g.split(/;\s*/).map((part, j) => ({ g: part, i: i + j * 0.5 })));
  senses.forEach(({ g, i }) => {
    const c = clean(g);
    const gw = c.split(' ');
    let s = -Infinity;
    if (c === q) s = 100;
    else if (` ${c} `.includes(` ${q} `)) s = 60 - Math.min(gw.length, 10);
    else if (qWords.every((w) => gw.includes(w))) s = 30 - Math.min(gw.length, 10);
    if (s === -Infinity) return;
    s -= i * 3;
    if (/\(/.test(g)) s -= 15; // the match needed a bracketed note dropped: a narrower meaning
    if (RARE.test(g)) s -= 40;
    best = Math.max(best, s);
  });
  return best + commonness(e) * 8 + (CORE_WORDS.has(e.simplified) ? 60 : 0);
}

/** English → Chinese, best first. */
export function searchEnglish(query: string, limit = 10): DictEntry[] {
  if (!entries) return [];
  const q = clean(query);
  const qWords = q.split(' ').filter(Boolean);
  if (qWords.length === 0) return [];
  const lists = qWords.map((w) => byWord.get(w) ?? []);
  if (lists.some((l) => l.length === 0)) return [];
  const shortest = [...lists].sort((a, b) => a.length - b.length)[0];
  const scored = shortest
    .map((i) => ({ e: entries![i], s: score(entries![i], q, qWords) }))
    .filter((x) => x.s > -Infinity)
    .sort((a, b) => b.s - a.s);
  const seen = new Set<string>();
  const out: DictEntry[] = [];
  for (const { e } of scored) {
    const k = `${e.simplified}|${e.pinyin}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

/** All entries for a Simplified or Traditional headword. */
export function lookupChinese(word: string): DictEntry[] {
  if (!entries) return [];
  return (byHead.get(word) ?? []).map((i) => entries![i]);
}

const CJK = /\p{Script=Han}/u;

/** Longest-match breakdown of Chinese text into dictionary words; other runs (A, 12, …) kept as one piece. */
export function segment(text: string): { word: string; entry: DictEntry | null }[] {
  const chars = [...text.replace(/\s+/g, '')];
  const out: { word: string; entry: DictEntry | null }[] = [];
  let i = 0;
  while (i < chars.length) {
    if (!CJK.test(chars[i])) {
      let j = i;
      while (j < chars.length && !CJK.test(chars[j])) j++;
      out.push({ word: chars.slice(i, j).join(''), entry: null });
      i = j;
      continue;
    }
    let matched = false;
    for (let len = Math.min(maxHead, chars.length - i); len >= 1; len--) {
      const w = chars.slice(i, i + len).join('');
      const hit = lookupChinese(w);
      if (hit.length > 0) {
        out.push({ word: w, entry: hit[0] });
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) { out.push({ word: chars[i], entry: null }); i++; }
  }
  return out;
}
