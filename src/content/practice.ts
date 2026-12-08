import type { Language, Syllable, Tone } from '../types';
import type { PracticeItem } from './types';
import { applyMandarinSandhi } from '../tones/sandhi';
import mandarin from './practice-mandarin.json';
import cantonese from './practice-cantonese.json';

/** `spoken`: tones as actually said, when the automatic tone changes get it wrong (e.g. a pause). */
export type Raw = { id: string; text: string; roman: string; english: string; spoken?: string };

/** Build items from raw content: parse romanisation, apply Mandarin tone sandhi for grading. */
export function buildItems(lang: Language, raw: Raw[]): PracticeItem[] {
  return raw.map((r) => {
    const chars = [...r.text];
    const parts = r.roman.trim().split(/\s+/);
    if (parts.length !== chars.length) throw new Error(`Content ${r.id}: ${chars.length} chars but ${parts.length} syllables`);
    const syllables: Syllable[] = parts.map((p, i) => {
      const m = /^([a-zü]+)([1-6])$/.exec(p);
      if (!m) throw new Error(`Content ${r.id}: bad syllable "${p}"`);
      return { char: chars[i], base: m[1], tone: Number(m[2]) as Tone };
    });
    let spoken = lang === 'mandarin' ? applyMandarinSandhi(syllables) : syllables;
    if (r.spoken) {
      const said = r.spoken.trim().split(/\s+/);
      if (said.length !== syllables.length) throw new Error(`Content ${r.id}: spoken has ${said.length} syllables`);
      spoken = syllables.map((x, i) => {
        const m = /^([a-zü]+)([1-6])$/.exec(said[i]);
        if (!m || m[1] !== x.base) throw new Error(`Content ${r.id}: spoken "${said[i]}" doesn't match "${x.base}"`);
        return { ...x, tone: Number(m[2]) as Tone };
      });
    }
    return { id: r.id, lang, text: r.text, english: r.english, syllables, spoken };
  });
}

const ITEMS: Record<Language, PracticeItem[]> = {
  mandarin: buildItems('mandarin', mandarin as Raw[]),
  cantonese: buildItems('cantonese', cantonese as Raw[]),
};

export const getPracticeItems = (lang: Language): PracticeItem[] => ITEMS[lang];

export const getPracticeItem = (id: string): PracticeItem | undefined =>
  ITEMS.mandarin.find((i) => i.id === id) ?? ITEMS.cantonese.find((i) => i.id === id);
