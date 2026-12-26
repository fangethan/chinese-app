import ToJyutpingModule from 'to-jyutping';
import type { DictEntry } from './dictionary';
import { readDictFile } from './dictFile';
import cccantoFile from '../../assets/dict/cccanto.dict';
import { CANTONESE_WORDS } from './cantoneseWords';
import { taught } from './taught';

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
    // Not at a / inside brackets: "(noun / adverb) yesterday" is one meaning.
    const e: DictEntry & { jyutping: string } = { traditional, simplified, pinyin, english: gloss.split(/\/(?![^(]*\))/), jyutping };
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

/** Jyutping for Chinese text, syllables separated by spaces; '' if any character is unknown. */
export function jyutpingOf(text: string): string {
  if (readingFixes[text]) return readingFixes[text];
  const list = ToJyutping.getJyutpingList(text) as [string, string | null][];
  if (list.some(([, j]) => !j)) return '';
  return list.map(([, j]) => j).join(' ');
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
