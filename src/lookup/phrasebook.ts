import { getScenarios, getStages } from '../content/course';
import type { Language } from '../types';
import { toSimplified } from './dictionary';
import { didYouMean } from './englishBreakdown';
import { findOrder } from './orders';
import { TRAVEL_PHRASES } from './travelPhrases';

/**
 * Whole phrases written in advance (travel phrases and the lessons' own), found however casually they are typed:
 * "wheres the loo" → "Where's the toilet?". Orders (orders.ts) are put together on the spot. Offline, on the iPhone and the web.
 */
export interface Phrase {
  english: string;
  mandarin: string;
  cantonese: string;
  /** Travel phrases and orders only: the Traditional characters people in Taiwan read. */
  taiwan?: string;
}

/** One way to ask for a phrase. `single`: written as one word ("Help!"). */
interface Way { phrase: Phrase; words: string[]; key: string; single: boolean }

/** Casual or shortened English → one standard wording, in order. Applied to what's typed and to the phrases alike. */
const REWRITE: [RegExp, string][] = [
  [/\([^)]*\)/g, ' '],
  [/[‘’]/g, "'"],
  [/\bwi-fi\b/g, 'wifi'],
  [/\bcan'?t\b|\bcannot\b/g, 'can not'],
  [/\bwon'?t\b/g, 'will not'],
  [/\b(do|does|did|is|are|was|have|has)n'?t\b/g, '$1 not'],
  [/\b(where|what|how|who|when|there|it|that|here)'?s\b/g, '$1 is'],
  [/\bi'?m\b/g, 'i am'],
  [/\bi'?d like\b/g, 'i would like'],
  [/\b(i|we)'ll\b|\bill(?= (have|take|buy)\b)/g, 'i will'],
  [/\bi'?ve\b/g, 'i have'],
  [/\bi have lost\b/g, 'i lost'],
  [/\b(this|that) one\b/g, '$1'],
  [/\b(there|any|some|enough|me) room\b/g, '$1 space'], // not "a room"
  [/\b1\b/g, 'one'],
  [/\b2\b/g, 'two'],
  [/\b3\b/g, 'three'],
  [/\b4\b/g, 'four'],
  [/\bwanna\b/g, 'want to'],
  [/\bgotta\b/g, 'have to'],
  [/\bgimme\b/g, 'give me'],
  [/\bu\b/g, 'you'],
  [/\b(could|may)\b/g, 'can'],
  [/[^a-z0-9 ]+/g, ' '],
  [/\b(a|an|the|please|pls|plz|some|any|(hi|hello|hey)( there)?|um|uh|so|just|at)\b/g, ' '],
  [/\s+/g, ' '],
  [/^ | $/g, ''],
  // "Is it spicy?" and "It's spicy" say different things, so "is" and "do" only go where people leave them out:
  // "where the toilet", "you take card".
  [/\b(are|am)\b/g, 'is'],
  [/\bdoes\b/g, 'do'],
  [/^((wh\w+|how)( (time|much|many|long|far))?) (is|do)\b/, '$1'],
  [/^do (?=you\b)/, ''],
  [/\b(near (here|me)|around here|close by|nearest|closest)\b/g, 'nearby'],
  [/\bi do not want\b|\bwithout\b/g, 'no'],
  // Asking for a thing is the same however it's put: "can I have", "I'd like", "give me" or only its name.
  [/^(i|we) (want|would like)\b/, 'i want'],
  [/^(can (i|we) (have|get)|can you give me|(i|we) will have|give me) (?!to\b)/, 'i want '],
  [/^i want (?!to\b|help\b)/, ''],
  [/^(is there|(have )?you got)\b/, 'you have'],
  [/^(you have .+) nearby$/, '$1'],
  [/^do (this|it) (have|contain)\b/, 'this have'],
  [/^(this|you) have (.+) in (it|this)$/, 'this have $2'],
  [/\b(bathroom|restroom|washroom|loo|wc)s?\b/g, 'toilet'],
  [/\b(mrt|subway|underground)\b/g, 'metro'],
  [/\bcab\b/g, 'taxi'],
];

function normalise(english: string): string[] {
  const text = REWRITE.reduce((s, [from, to]) => s.replace(from, to), english.toLowerCase());
  return text.split(' ').filter(Boolean).map((w) => (w.length > 3 ? w.replace(/([^s])s$/, '$1') : w));
}

/** Small words before or after a phrase that don't change it, as normalise() leaves them. */
const EXTRA = /^(excuse me|(i is )?sorry|ok(ay)?) | ((over|in|from) )?here$| ((right|for) )?(now|today|tonight)$| for (me|us)$| thank( you)?$/;

const HAN = /\p{Script=Han}/u;
const NEGATIVE = new Set(['no', 'not', 'never']);
const isNegative = (words: string[]) => words.some((w) => NEGATIVE.has(w));

/**
 * The lessons' phrases and conversation lines that exist in both languages. Open answers are the learner's own, and
 * a line about a Chinese word ("And 尚未?") isn't one to say.
 */
function lessonPhrases(): [ways: string[], phrase: Phrase][] {
  const lines = (lang: Language) => [...getStages(lang).flatMap((s) => s.units), ...getScenarios(lang)]
    .flatMap((u) => [...u.phrases, ...u.dialogue.filter((l) => !l.answers).map((l) => l.item)]);
  const cantonese = new Map(lines('cantonese').map((i) => [i.english, i.text]));
  return lines('mandarin').flatMap((i): [string[], Phrase][] => {
    const c = cantonese.get(i.english);
    return c && !HAN.test(i.english) ? [[i.english.split(';'), { english: i.english[0].toUpperCase() + i.english.slice(1), mandarin: i.text, cantonese: c }]] : [];
  });
}

let book: { ways: Way[]; weight: (word: string) => number } | null = null;

/** Built once, on the first search. Needs loadDictionary() first. */
function load() {
  if (book) return book;
  const travel = TRAVEL_PHRASES.map(([ways, taiwan, cantonese]): [string[], Phrase] =>
    [ways, { english: ways[0], mandarin: toSimplified(taiwan), cantonese, taiwan }]);
  // The first phrase for a wording keeps it, so a travel phrase isn't listed again as a lesson's.
  const owner = new Map<string, Phrase>();
  const ways = [...travel, ...lessonPhrases()].flatMap(([asked, phrase]) => asked.map((way): Way => {
    const words = normalise(way);
    return { phrase, words, key: words.join(' '), single: !way.trim().includes(' ') };
  })).filter((w) => {
    if (!w.key) return false;
    if (!owner.has(w.key)) owner.set(w.key, w.phrase);
    return owner.get(w.key) === w.phrase;
  });
  // Rare words ("allergic") say more about what's meant than common ones ("where").
  const uses = new Map<string, number>();
  for (const w of ways) for (const x of new Set(w.words)) uses.set(x, (uses.get(x) ?? 0) + 1);
  return (book = { ways, weight: (x) => Math.log(1 + ways.length / (uses.get(x) ?? 1)) });
}

/** Chinese without its punctuation and spaces. */
export const bare = (chinese: string) => chinese.replace(/[\p{P}\s]/gu, '');

let byChinese: Map<string, Phrase> | null = null;

/** The phrase whose Mandarin or Cantonese is exactly what was typed, in either character style. Needs loadDictionary() first. */
export function findChinese(typed: string): Phrase | undefined {
  const key = (chinese: string) => bare(toSimplified(chinese));
  if (!byChinese) {
    byChinese = new Map();
    for (const p of new Set(load().ways.map((w) => w.phrase))) {
      for (const k of [key(p.mandarin), key(p.cantonese)]) if (!byChinese.has(k)) byChinese.set(k, p);
    }
  }
  return byChinese.get(key(typed));
}

const CLOSE = 0.55;
const MAX_CLOSE = 3;

/**
 * The phrase that means what was typed, or up to three similar ones to choose from. A similar phrase is never given
 * as the answer, and one that adds or drops a "not" isn't offered at all.
 */
export function findPhrases(typed: string): { exact?: Phrase; close: Phrase[] } {
  const { ways, weight } = load();
  // One bare word ("water") is a dictionary search: "Can I have some water?" is only offered.
  const single = !typed.trim().includes(' ');
  const exactly = (key: string) => ways.find((w) => w.key === key && (w.single || !single))?.phrase;

  let words = normalise(typed);
  let exact = exactly(words.join(' '));
  if (!exact && words.length) {
    const fixed = didYouMean(words.join(' '));
    if (fixed) {
      words = normalise(fixed);
      exact = exactly(words.join(' '));
    }
  }
  const order = !exact && !single && findOrder(typed);
  if (order) exact = { ...order, mandarin: toSimplified(order.taiwan) };
  // One at a time, only while nothing matches: "Can I leave my luggage here today?" needs its "here".
  for (let said = words.join(' '); !exact && EXTRA.test(said);) {
    said = said.replace(EXTRA, '');
    // "Why now?" isn't "Why?", and "good, thanks" isn't "so good" (delicious)
    if (!/^(why|good)$/.test(said)) exact = exactly(normalise(said).join(' '));
  }
  if (exact || !words.length) return { exact, close: [] };

  const total = (list: string[]) => list.reduce((n, w) => n + weight(w), 0);
  const scored = ways
    .filter((w) => isNegative(w.words) === isNegative(words))
    .map((w) => ({ phrase: w.phrase, score: (2 * total(w.words.filter((x) => words.includes(x)))) / (total(w.words) + total(words)) }))
    .filter((w) => w.score >= CLOSE)
    .sort((a, b) => b.score - a.score);
  return { exact, close: [...new Set(scored.map((w) => w.phrase))].slice(0, MAX_CLOSE) };
}
