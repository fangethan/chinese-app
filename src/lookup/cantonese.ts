import ToJyutpingModule from 'to-jyutping';
import type { DictEntry } from './dictionary';
import { readDictFile } from './dictFile';
import cccantoFile from '../../assets/dict/cccanto.dict';
import { CANTONESE_READINGS, CANTONESE_WORDS } from './cantoneseWords';
import { lessonUnits, taught } from './taught';

const ToJyutping = (ToJyutpingModule as any).default ?? ToJyutpingModule;

export interface CantoneseForm {
  text: string;
  jyutping: string;
  /** True for a real spoken Cantonese word; false = the written form read in Cantonese. */
  spoken: boolean;
}

/** CC-Canto (Pleco, CC BY-SA 3.0): spoken Cantonese words and corrected readings, loaded with the dictionary. */
type CantoRaw = [string, string, string, string, string];
let cantoByHead: Map<string, DictEntry[]> | null = null;
let readingFixes: Record<string, string> = {};
let cantoGlosses: string[] = [];

/** Load the Cantonese dictionary (called by loadDictionary). */
export async function loadCantonese(): Promise<void> {
  if (cantoByHead) return;
  const words = await readDictFile<CantoRaw[]>(cccantoFile);
  readingFixes = require('../../assets/dict/canto-readings.json') as Record<string, string>;
  const map = new Map<string, DictEntry[]>();
  for (const [traditional, simplified, pinyin, jyutping, gloss] of words) {
    const e: DictEntry & { jyutping: string } = {
      traditional, simplified, jyutping,
      pinyin: pinyin.replace(/(\d)-?(?=[a-z]|$)/gi, '$1 ').trim(), // some are run together: "wo3men5 de5"
      english: gloss.split(/\/(?![^(]*\))/), // not at a / inside brackets: "(noun / adverb) yesterday" is one meaning
    };
    for (const k of new Set([traditional, simplified])) {
      const l = map.get(k);
      if (l) l.push(e); else map.set(k, [e]);
    }
  }
  cantoByHead = map;
  cantoGlosses = words.map((w) => w[4]);
}

/** Every English meaning in CC-Canto, so its words ("Hainanese") count as real English words too. */
export const cantoneseGlosses = (): string[] => cantoGlosses;

/** Spoken-Cantonese dictionary entries for a headword (Traditional or Simplified). */
export function lookupCantonese(word: string): DictEntry[] {
  return cantoByHead?.get(word) ?? [];
}

type Read = [char: string, jyutping: string | null][];
const joined = (list: Read) => (list.every(([, j]) => j) ? list.map(([, j]) => j).join(' ') : '');

/** How the lessons read their words, and to-jyutping reading any text the same way. */
let fromLessons: { readings: Map<string, string>; read: (text: string) => Read } | null = null;
function lessons() {
  if (fromLessons) return fromLessons;
  const readings = new Map(Object.entries(CANTONESE_READINGS));
  for (const u of lessonUnits('cantonese')) for (const x of [...u.items, ...u.phrases]) readings.set(x.text, x.syllables.map((s) => s.base + s.tone).join(' '));
  const words = [...readings].filter(([word]) => [...word].length > 1); // one character's reading depends on its word
  const reader = ToJyutping.customize(Object.fromEntries(words));
  return (fromLessons = { readings, read: (text) => reader.getJyutpingList(text) });
}

/** Jyutping for Chinese text, syllables separated by spaces; '' if any character is unknown. */
export function jyutpingOf(text: string): string {
  return lessons().readings.get(text) ?? readingFixes[text] ?? joined(lessons().read(text));
}

/** Jyutping for each word of a sentence, as said there (行 is haang4 in 點行, hong4 in 銀行); '' where it isn't known. */
export function jyutpingInSentence(words: string[]): string[] {
  const list = lessons().read(words.join(''));
  return words.map((word) => joined(list.splice(0, [...word].length)));
}

/**
 * Cantonese side of a result: the word Cantonese speakers actually say (everyday swaps like 什么 → 乜嘢, or the
 * same word when the lessons or CC-Canto have it), else the written form read in Cantonese, labelled as such.
 */
export function cantoneseFor(e: DictEntry): CantoneseForm {
  const swap = CANTONESE_WORDS[e.simplified];
  if (swap) return { text: swap, jyutping: jyutpingOf(swap), spoken: true };
  const lesson = taught('cantonese').get(e.traditional); // 因此 is taught as "therefore (written)"
  const spoken = lesson ? !lesson.endsWith('(written)') : lookupCantonese(e.traditional).length > 0;
  return { text: e.traditional, jyutping: jyutpingOf(e.traditional), spoken };
}
