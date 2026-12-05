/** Voiced-like tone: fundamental + 2nd harmonic. hzAt(t) gives instantaneous f0. */
export function synth(seconds: number, hzAt: (t: number) => number, rate = 16000, amp = 0.5): Float32Array {
  const n = Math.round(seconds * rate);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    phase += (2 * Math.PI * hzAt(i / rate)) / rate;
    out[i] = amp * (Math.sin(phase) + 0.3 * Math.sin(2 * phase));
  }
  return out;
}
export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
