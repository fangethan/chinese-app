import type { Syllable } from '../types';

/** Tones as actually spoken: 一/不 changes and 3-3 → 2-3. Returns new objects. */
export function applyMandarinSandhi(syllables: Syllable[]): Syllable[] {
  const out = syllables.map((s) => ({ ...s }));
  for (let i = 0; i < out.length - 1; i++) {
    const next = syllables[i + 1].tone;
    if (out[i].char === '一' && out[i].base === 'yi') out[i].tone = next === 4 ? 2 : next === 5 ? out[i].tone : 4;
    else if (out[i].char === '不' && out[i].base === 'bu' && next === 4) out[i].tone = 2;
  }
  for (let i = 0; i < out.length - 1; i++) {
    if (out[i].tone === 3 && out[i + 1].tone === 3) out[i].tone = 2;
  }
  return out;
}
