import ToJyutpingModule from 'to-jyutping';
import type { DictEntry } from './dictionary';

const ToJyutping = (ToJyutpingModule as any).default ?? ToJyutpingModule;

export interface CantoneseForm {
  text: string;
  jyutping: string;
  /** True for a real spoken Cantonese word; false = the written form read in Cantonese. */
  spoken: boolean;
}

/** Jyutping for Chinese text, syllables separated by spaces; '' if any character is unknown. */
export function jyutpingOf(text: string): string {
  const list = ToJyutping.getJyutpingList(text) as [string, string | null][];
  if (list.some(([, j]) => !j)) return '';
  return list.map(([, j]) => j).join(' ');
}

/** Cantonese side of a result. Until the Cantonese dictionary is added: the written form, labelled as such. */
export function cantoneseFor(e: DictEntry): CantoneseForm {
  return { text: e.traditional, jyutping: jyutpingOf(e.traditional), spoken: false };
}
