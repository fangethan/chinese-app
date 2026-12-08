import type { Syllable } from '../types';

const NUMERALS = new Set([...'零一二三四五六七八九十两百千万']);
/** 一 stays yī as a number: counting (一二三), and dates or ordinals (一号, 一月, 星期一, 第一). */
function isNumber一(xs: Syllable[], i: number): boolean {
  const prev = xs[i - 1]?.char ?? '';
  const next = xs[i + 1]?.char ?? '';
  return NUMERALS.has(prev) || NUMERALS.has(next) || ['号', '月', '日'].includes(next) || ['第', '期'].includes(prev);
}

/** Tones as actually spoken: 一/不 changes and 3-3 → 2-3. Returns new objects. */
export function applyMandarinSandhi(syllables: Syllable[]): Syllable[] {
  const out = syllables.map((s) => ({ ...s }));
  for (let i = 0; i < out.length - 1; i++) {
    const next = syllables[i + 1].tone;
    if (out[i].char === '一' && out[i].base === 'yi') {
      if (!isNumber一(syllables, i)) out[i].tone = next === 4 ? 2 : next === 5 ? out[i].tone : 4;
    } else if (out[i].char === '不' && out[i].base === 'bu' && next === 4) out[i].tone = 2;
  }
  for (let i = 0; i < out.length - 1; i++) {
    if (out[i].tone === 3 && out[i + 1].tone === 3) out[i].tone = 2;
  }
  return out;
}
