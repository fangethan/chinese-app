import type { PracticeItem } from '../content/types';
import type { Language, Tone } from '../types';

const ORDINALS: Record<Tone, string> = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth' };

export function toneOrdinal(t: Tone, lang: Language = 'cantonese'): string {
  return lang === 'mandarin' && t === 5 ? 'neutral' : ORDINALS[t];
}

const DESCRIPTIONS: Record<Language, Partial<Record<Tone, string>>> = {
  mandarin: { 1: 'high and flat', 2: 'rising', 3: 'low and dipping', 4: 'falling sharply', 5: 'short and light' },
  cantonese: {
    1: 'high and flat', 2: 'rising from mid to high', 3: 'mid and flat',
    4: 'low and falling', 5: 'rising from low to mid', 6: 'low and flat',
  },
};

export function toneDescription(lang: Language, t: Tone): string {
  return DESCRIPTIONS[lang][t] ?? '';
}

const MARKS: Record<string, string[]> = {
  a: ['ā', 'á', 'ǎ', 'à'], e: ['ē', 'é', 'ě', 'è'], i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'], u: ['ū', 'ú', 'ǔ', 'ù'], ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

/** Mandarin: tone-marked pinyin. Cantonese: Jyutping with tone number. */
export function romanizeWithTone(lang: Language, base: string, tone: Tone): string {
  if (lang === 'cantonese') return `${base}${tone}`;
  const s = base.replace(/v/g, 'ü');
  if (tone === 5 || tone === 6) return s;
  let at = s.search(/[ae]/);
  if (at < 0) at = s.indexOf('ou');
  if (at < 0) for (let i = s.length - 1; i >= 0; i--) if (MARKS[s[i]]) { at = i; break; }
  if (at < 0) return s;
  return s.slice(0, at) + MARKS[s[at]][tone - 1] + s.slice(at + 1);
}

/** A whole word or sentence that way, as it's said. */
export const romanize = ({ lang, spoken }: Pick<PracticeItem, 'lang' | 'spoken'>) =>
  spoken.map((s) => romanizeWithTone(lang, s.base, s.tone)).join(' ');
