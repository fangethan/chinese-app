import type { Language, Syllable } from '../types';

export interface PracticeItem {
  id: string;
  lang: Language;
  text: string;
  english: string;
  /** Dictionary tones. */
  syllables: Syllable[];
  /** Tones as actually spoken (Mandarin sandhi applied); what the user is graded against. */
  spoken: Syllable[];
}
