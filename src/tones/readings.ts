import { pinyin } from 'pinyin-pro';
import ToJyutpingModule from 'to-jyutping';
import type { Language } from '../types';

const ToJyutping = (ToJyutpingModule as any).default ?? ToJyutpingModule;

/** Toneless reading of each character as said in this text (了 le or liao); null where there isn't one. */
export function readings(lang: Language, text: string): (string | null)[] {
  if (lang === 'mandarin') {
    return pinyin(text, { toneType: 'none', type: 'array', v: true }).map((r) => r.replace(/v/g, 'ü') || null);
  }
  return ToJyutping.getJyutpingList(text).map(([, r]: [string, string | null]) => r?.replace(/[1-6]$/, '') ?? null);
}
