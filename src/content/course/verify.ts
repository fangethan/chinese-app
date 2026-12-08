import { pinyin } from 'pinyin-pro';
import type { Language } from '../../types';

/** One romanisation that doesn't match the dictionary. */
export interface RomanisationProblem { id: string; text: string; expected: string; actual: string }

const normMandarin = (s: string) => s.replace(/v/g, 'ü').replace(/0$/, '5');

function expected(lang: Language, text: string): string[] {
  if (lang === 'mandarin') {
    return pinyin(text, { toneType: 'num', type: 'array', toneSandhi: false }).map(normMandarin);
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ToJyutping = require('to-jyutping');
  const tj = ToJyutping.default ?? ToJyutping;
  return (tj.getJyutpingList(text) as [string, string | null][]).map(([, j]) => j ?? '?');
}

/**
 * Everyday readings the dictionary lists under another spelling, per character
 * (谁 is shuí in the dictionary but almost always said shéi; 空 kòng in 有空; 嗎 maa3, 呢 ni1).
 */
const VARIANTS: Record<Language, Record<string, string[]>> = {
  mandarin: { 谁: ['shei2'], 空: ['kong4'] },
  // Hong Kong colloquial readings: 訂房 deng6 fong2, 間房 gaan1, 幾位 wai2, 轉左 zyun3.
  cantonese: { 嗎: ['maa3'], 呢: ['ni1'], 訂: ['deng6'], 房: ['fong2'], 間: ['gaan1'], 位: ['wai2'], 轉: ['zyun3'] },
};

/**
 * Compare an item's romanisation with the dictionary reading (dictionary tones,
 * before Mandarin tone sandhi). Used by tests so wrong content can't ship.
 */
export function checkRomanisation(lang: Language, raw: { id: string; text: string; roman: string }): RomanisationProblem[] {
  const want = expected(lang, raw.text);
  const got = raw.roman.trim().split(/\s+/).map((p) => (lang === 'mandarin' ? normMandarin(p) : p));
  // Mandarin: a light neutral tone (5) after the first syllable is standard even where the
  // dictionary lists a full tone (谢谢 xièxie). Any other difference is an error.
  const chars = [...raw.text];
  const same = want.length === got.length && want.every((w, i) =>
    w === got[i]
    || (VARIANTS[lang][chars[i]] ?? []).includes(got[i])
    || (lang === 'mandarin' && i > 0 && got[i] === w.replace(/[1-5]$/, '5')));
  return same ? [] : [{ id: raw.id, text: raw.text, expected: want.join(' '), actual: got.join(' ') }];
}
