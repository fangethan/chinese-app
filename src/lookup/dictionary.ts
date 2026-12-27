import { EVERYDAY_ANSWERS, OWN_ENTRIES, plainForms, PREFERRED_READING, TWO_WORDS, unjoined } from './coreWords';
import { numerals } from '../feedback/transcript';
import type { Language } from '../types';
import { cantoneseGlosses, loadCantonese, lookupCantonese } from './cantonese';
import { readDictFile } from './dictFile';
import { taught } from './taught';
import cedictFile from '../../assets/dict/cedict.dict';
import everydayFile from '../../assets/dict/everyday.dict';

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
/** scripts/build-everyday-words.mjs */
type Everyday = { answers: Record<string, string>; uses: Record<string, number> };

let entries: DictEntry[] | null = null;
/** English word → entry indexes. */
let byWord = new Map<string, number[]>();
/** Simplified or Traditional headword → entry indexes. */
let byHead = new Map<string, number[]>();
let maxHead = 1;
/** Everyday English → what people say for it, best first: people's translations, and EVERYDAY_ANSWERS over them. */
let everydayWords = new Map<string, string[]>();
/** How many sentences use each word (Simplified), up to 30. */
let uses: Record<string, number> = {};
let loading: Promise<void> | null = null;

/** Labels that mark a word as rare, old or regional: pushed down the results. */
const RARE = /\((literary|archaic|classical|old|dialect|Tw|obsolete|onom\.|bound form|hon\.|humble|slang|name|idiom|lit\.|fig\.|euphemism|Internet)[^)]*\)/i;

/** CC-CEDICT's label on a slur or insult: "(derog.) Taiwanese", "(vulgar) …". Only the label, not the plain word. */
const DEROGATORY = /\((derog|offensive|vulgar)[^)]*\)/i;
const clean = (g: string) =>
  g.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^to /, '');
const words = (s: string) => clean(s).split(' ').filter((w) => w.length > 0);
/** Words written inside brackets, e.g. "hot (spicy)" → "spicy". */
const bracketed = (g: string) => [...g.matchAll(/\(([^)]*)\)/g)].map((m) => clean(m[1])).filter(Boolean);

const yieldToScreen = () => new Promise<void>((r) => setTimeout(r, 0));
const CHUNK = 8000;

/** Build the indexes in chunks, yielding between them so the screen stays responsive. */
async function build(raw: Raw[]) {
  const list: DictEntry[] = [];
  const w = new Map<string, number[]>();
  const h = new Map<string, number[]>();
  let longest = 1;
  const add = <K>(m: Map<K, number[]>, k: K, i: number) => {
    const l = m.get(k);
    if (!l) m.set(k, [i]); else if (l[l.length - 1] !== i) l.push(i);
  };
  for (let start = 0; start < raw.length; start += CHUNK) {
    for (let i = start; i < Math.min(start + CHUNK, raw.length); i++) {
      const [simplified, traditional, pinyin, g] = raw[i];
      const e: DictEntry = { simplified, traditional, pinyin, english: g.split('/') };
      list.push(e);
      for (const gl of e.english) {
        for (const x of words(gl)) add(w, x, i);
        for (const b of bracketed(gl)) for (const x of b.split(' ')) add(w, x, i);
      }
      add(h, simplified, i);
      if (traditional !== simplified) add(h, traditional, i);
      add(h, traditional.replace(/[臺檯颱]/g, '台'), i); // as Taiwan writes it: 台灣, 櫃台
      longest = Math.max(longest, [...simplified].length);
    }
    await yieldToScreen();
  }
  byWord = w; byHead = h; maxHead = longest;
  entries = list; // only now is the dictionary "loaded"
}

/** Load once, in the background (a few seconds on a phone). Safe to call repeatedly; retried after a failure. */
export function loadDictionary(): Promise<void> {
  if (entries) return Promise.resolve();
  loading ??= (async () => {
    await yieldToScreen(); // let the screen show "Loading…" first
    // Lazy: the dictionary data is only read when Look it up is first used.
    const [raw, said] = await Promise.all([readDictFile<Raw[]>(cedictFile), readDictFile<Everyday>(everydayFile)]);
    everydayWords = new Map([...Object.entries(said.answers).map(([w, chinese]): [string, string[]] => [w, chinese.split(',')]), ...EVERYDAY_ANSWERS]);
    uses = said.uses;
    await build(raw);
    await loadCantonese();
  })().catch((e: unknown) => {
    loading = null; // a later call can try again
    throw e;
  });
  return loading;
}

export const isDictionaryLoaded = () => entries !== null;

function score(e: DictEntry, q: string, qWords: string[]): number {
  let best = -Infinity;
  // "I; me; my" is three meanings: match each on its own. Position = how central the meaning is.
  const senses = e.english.flatMap((g, i) => g.split(/;\s*/).map((part, j) => ({ g: part, pos: i + j * 0.5 })));
  senses.forEach(({ g, pos }) => {
    const c = clean(g);
    const gw = c.split(' ');
    let s = -Infinity;
    if (c === q) s = 100;
    // "hot (spicy)" for "spicy"; a leading bracket only qualifies the word ("(chicken) egg" isn't "chicken").
    else if (bracketed(g.replace(/^\s*\([^)]*\)/, '')).includes(q)) s = 70;
    else if (` ${c} `.includes(` ${q} `)) s = 60 - Math.min(gw.length, 10);
    else if (qWords.every((w) => gw.includes(w))) s = 30 - Math.min(gw.length, 10);
    if (s === -Infinity) return;
    s -= pos * 4;
    if (RARE.test(g)) s -= 40;
    best = Math.max(best, s);
  });
  if (best === -Infinity) return best;
  // A word that is a slur or insult in any of its meanings is never offered for plain English: "Taiwanese"
  // isn't 台巴子, and "foreigner" isn't 毛子 (also "Russian (derog.)").
  if (e.english.some((g) => DEROGATORY.test(g))) return -Infinity;
  // An entry marked rare/honorific/literary anywhere is a specialist word: push it down as a whole.
  if (e.english.some((g) => RARE.test(g))) best -= 25;
  return best + Math.log1p(uses[e.simplified] ?? 0) * 8;
}

/** What was asked, plain: "I’m" → i, but "let's" stays, as it has an answer of its own. */
const asked = (text: string) => {
  const q = clean(text.replace(/[‘’]/g, "'"));
  return everydayWords.has(q) ? q : unjoined(q);
};

/** What people say for `q` or its plain form, best first; [] when it isn't an everyday word. */
const everyday = (q: string): DictEntry[] =>
  [q, ...plainForms(q)].map((form) => everydayWords.get(form)).find(Boolean)
    ?.map((word) => OWN_ENTRIES.get(word) ?? lookupChinese(word)[0]) ?? [];

/** English → Chinese, best first: what people say, then the dictionary's own matches. */
export function searchEnglish(query: string, limit = 10): DictEntry[] {
  if (!entries) return [];
  const q = asked(query);
  if (!q) return [];
  const pool = [...rank(q), ...everyday(q).map((e, k) => ({ e, s: 10_000 - k }))];
  if (!q.includes(' ')) pool.push(...(plainForms(q).map(rank).find((found) => found.length > 0) ?? []));
  pool.sort((a, b) => b.s - a.s);
  const seen = new Set<string>();
  const out: DictEntry[] = [];
  for (const { e } of pool) {
    const k = `${e.simplified}|${e.pinyin}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

/** Scored candidates for one query (all its words must appear in a gloss). */
function rank(q: string): { e: DictEntry; s: number }[] {
  const qWords = q.split(' ').filter(Boolean);
  const lists = qWords.map((w) => byWord.get(w) ?? []);
  if (lists.some((l) => l.length === 0)) return [];
  const shortest = [...lists].sort((a, b) => a.length - b.length)[0];
  return shortest
    .map((i) => ({ e: entries![i], s: score(entries![i], q, qWords) }))
    .filter((x) => x.s > -Infinity);
}

/** All entries for a Simplified or Traditional headword, everyday reading first. */
export function lookupChinese(word: string): DictEntry[] {
  if (!entries) return [];
  const all = (byHead.get(word) ?? []).map((i) => entries![i]);
  // Not in the Mandarin dictionary: a spoken Cantonese word (走冰, 乜嘢…) from CC-Canto.
  if (all.length === 0) return lookupCantonese(word);
  const rank = (e: DictEntry) =>
    (PREFERRED_READING[word] === e.pinyin ? 0 : 10)
    + (/^[a-zü]/.test(e.pinyin) ? 0 : 5) // proper nouns (capitalised pinyin) last
    + (e.simplified === word ? 0 : 1);
  return all.sort((a, b) => rank(a) - rank(b) || b.english.length - a.english.length);
}

const CJK = /\p{Script=Han}/u;

/** "25" as Chinese, so a number in a sentence has a reading: 二十五 er4 shi2 wu3. */
function numberEntry(digits: string): DictEntry {
  const n = numerals(digits);
  const pinyin = [...n].map((c) => lookupChinese(c)[0]?.pinyin ?? '').join(' ');
  return { simplified: n, traditional: n, pinyin, english: [digits] };
}

/** One piece of a segmented sentence. `number`: digits ("25"), with their Chinese reading as the entry. */
export interface Segment { word: string; entry: DictEntry | null; number?: true }

const lessonMeaning = (e: DictEntry, lang?: Language) => (lang !== 'cantonese' && taught('mandarin').get(e.simplified))
  || (lang !== 'mandarin' && taught('cantonese').get(e.traditional));
const isTaught = (word: string) => lookupChinese(word).some((e) => lessonMeaning(e));

/** Whether a word nobody is taught would cut one that is: 用手 in 用手机 (手机 "phone"), 食豬 in 食豬肉 (豬肉 "pork"). */
const cutsTaughtWord = (chars: string[], from: number, to: number) => to - from > 1 && !isTaught(chars.slice(from, to).join(''))
  && [2, 3, 4].some((len) => to - 1 + len <= chars.length && isTaught(chars.slice(to - 1, to - 1 + len).join('')));

/**
 * Longest-match breakdown of Chinese text into dictionary words. Other runs are kept as one piece: digits
 * ("12") come with their Chinese number reading, anything else (A, …) has no entry.
 */
export function segment(text: string): Segment[] {
  const chars = [...text.replace(/\s+/g, '')];
  const out: Segment[] = [];
  let i = 0;
  while (i < chars.length) {
    if (!CJK.test(chars[i])) {
      let j = i;
      while (j < chars.length && !CJK.test(chars[j])) j++;
      const run = chars.slice(i, j).join('');
      out.push(/^[0-9]+$/.test(run) ? { word: run, entry: numberEntry(run), number: true } : { word: run, entry: null });
      i = j;
      continue;
    }
    let matched = false;
    for (let len = Math.min(maxHead, chars.length - i); len >= 1; len--) {
      const w = chars.slice(i, i + len).join('');
      const hit = lookupChinese(w);
      const apart = TWO_WORDS.has(w) || TWO_WORDS.has(`${w}|${chars[i + len]}`);
      if (hit.length > 0 && !apart && !cutsTaughtWord(chars, i, i + len)) {
        // Cantonese 晒 "all" and 吓 "a bit" look like the Simplified form of 曬 "to sun" and 嚇 "to scare": kept as written.
        out.push({ word: w, entry: taught('cantonese').has(w) ? { ...hit[0], traditional: w } : hit[0] });
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) { out.push({ word: chars[i], entry: null }); i++; }
  }
  return out;
}

/** What people say for `phrase`, else the best entry that has it as one of its meanings word for word ("milk tea" → 奶茶), or null. */
export function exactEnglish(phrase: string): DictEntry | null {
  if (!entries) return null;
  const q = asked(phrase);
  if (!q) return null;
  const exact = (form: string) => rank(form)
    .filter(({ e }) => e.english.some((g) => g.split(/;\s*/).some((p) => clean(p) === form || bracketed(p).includes(form))))
    .sort((a, b) => b.s - a.s)[0]?.e;
  return everyday(q)[0] ?? [q, ...plainForms(q)].map(exact).find(Boolean) ?? null;
}

/** Every English word the dictionary knows, with how many entries use it (for spelling suggestions). */
export function englishVocabulary(): Map<string, number> {
  const v = new Map([...byWord].map(([w, l]) => [w, l.length]));
  // Words only CC-Canto uses ("Hainanese" in 海南雞飯) are real words too.
  for (const g of cantoneseGlosses()) for (const w of words(g)) v.set(w, (v.get(w) ?? 0) + 1);
  // So are "forgot" and "favourite", which no dictionary meaning uses.
  for (const w of everydayWords.keys()) v.set(w, (v.get(w) ?? 0) + 1);
  return v;
}

let names: Map<string, string> | null = null;

/**
 * Words the dictionaries nearly always write with a capital (places, peoples, languages: "Hainanese", "Japanese"
 * 678 times to 3), lowercase → capitalised. Ordinary words ("chicken": 8 to 190) aren't. Worked out once.
 */
export function capitalisedNames(): Map<string, string> {
  if (names) return names;
  const caps = new Map<string, { word: string; n: number }>();
  const lower = new Map<string, number>();
  for (const g of [...(entries ?? []).flatMap((e) => e.english), ...cantoneseGlosses()]) {
    for (const w of g.match(/[A-Za-z]{2,}/g) ?? []) {
      if (/^[A-Z][a-z]+$/.test(w)) {
        const k = w.toLowerCase();
        caps.set(k, { word: w, n: (caps.get(k)?.n ?? 0) + 1 });
      } else if (/^[a-z]+$/.test(w)) lower.set(w, (lower.get(w) ?? 0) + 1);
    }
  }
  names = new Map([...caps].filter(([k, c]) => c.n >= 10 * (lower.get(k) ?? 0)).map(([k, c]) => [k, c.word]));
  return names;
}

/** Meanings a word card never shows: insults, slang, exclamations, sounds, fragments, dated or proper-name senses, notes on how it's said. */
const NOT_FOR_CARDS = /\((slang|Internet|interj|onom|bound form|dialect|phonetic|archaic|literary|old|obsolete|name|derog)[^)]*\)|\ba derogatory\b|\bpr\. \[/i;

/**
 * One short, plain meaning for a word card: the sense the person typed ("oolong" for 乌龙, not its first
 * sense "black dragon"), else what the lessons say it means, else the dictionary's first everyday sense. Labels
 * and notes are dropped ("chicken rice [written and colloquial]" → "chicken rice"); measure words say "measure word".
 * null when every sense is slang, an exclamation or a sound, so a card shows no meaning rather than a wrong one.
 */
export function cardMeaning(e: DictEntry, typed: string[] = [], lang?: Language): string | null {
  const wanted = new Set(typed.map((w) => w.toLowerCase()));
  const lesson = lessonMeaning(e, lang);
  const senses = [...(lesson ? cardSenses([lesson]) : []), ...cardSenses(e.english)];
  return (senses.find((s) => s.words.length > 0 && s.words.every((w) => wanted.has(w))) ?? senses[0])?.plain ?? null;
}

/** Each sense a card may show, plain, with its words. A label covers its whole meaning: "(slang) to be infatuated with; to adore". */
const cardSenses = (english: string[]): { plain: string; words: string[] }[] => english.filter((g) => !NOT_FOR_CARDS.test(g))
  .flatMap((g) => (/^\(?classifier\b/i.test(g) ? ['measure word'] : withoutNotes(g).split(';')))
  // A name without what it is ("Sydney, capital of New South Wales, Australia"), and no full stop.
  .map((s) => s.replace(/^(\s*[A-Z][^,]*),.*$/, '$1').trim().replace(/(\w)\.$/, '$1'))
  .map((plain) => ({ plain, words: words(plain) }))
  .filter(({ plain }) => plain && !CJK.test(plain) && !/^(noun|verb|adj|adv)$/.test(plain));

const withoutNotes = (gloss: string) => gloss.replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/\s+/g, ' ');

/** Simplified form, word by word (么 alone looks like a Traditional 幺): "烏龙" becomes "乌龙", "什么" stays. */
export const toSimplified = (text: string) =>
  text.replace(/\S+/g, (run) => segment(run).map((s) => (s.entry && !s.number ? s.entry.simplified : s.word)).join(''));
