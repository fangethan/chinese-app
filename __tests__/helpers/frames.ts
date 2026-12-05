import type { PitchFrame } from '../../src/types';
/** Build 10 ms frames from a spec like [['v', 200, 15], ['u', 5]] = 15 voiced frames at 200 Hz then 5 unvoiced. */
export function frames(spec: (['v', number | ((i: number) => number), number] | ['u', number])[]): PitchFrame[] {
  const out: PitchFrame[] = [];
  for (const s of spec) {
    if (s[0] === 'u') for (let i = 0; i < s[1]; i++) out.push({ t: out.length * 0.01 + 0.005, hz: null });
    else for (let i = 0; i < s[2]; i++) out.push({ t: out.length * 0.01 + 0.005, hz: typeof s[1] === 'number' ? s[1] : s[1](i) });
  }
  return out;
}
