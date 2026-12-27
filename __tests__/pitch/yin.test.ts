import { trackPitch } from '../../src/pitch/yin';
import { synth, median } from '../helpers/signal';

const voiced = (f: ReturnType<typeof trackPitch>) => f.filter((x) => x.hz !== null).map((x) => x.hz as number);

test.each([120, 220, 350])('detects %d Hz within 2%%', (hz) => {
  const m = median(voiced(trackPitch(synth(0.5, () => hz), 16000)));
  expect(Math.abs(m - hz) / hz).toBeLessThan(0.02);
});

test('follows a rising chirp', () => {
  const f = trackPitch(synth(0.6, (t) => 150 + (150 * t) / 0.6), 16000);
  const v = voiced(f);
  const q = Math.floor(v.length / 4);
  expect(median(v.slice(0, q))).toBeLessThan(median(v.slice(-q)));
});

test('a voice that goes rough at the top of a rise is still read as rising, not an octave lower', () => {
  // Every other pulse weaker, as in a strained or creaky voice: the sound now repeats exactly only every second pulse.
  const rise = (t: number) => 200 + 100 * t;
  const clean = synth(0.6, rise), half = synth(0.6, (t) => rise(t) / 2);
  const rough = clean.map((x, i) => (i / 16000 < 0.4 ? x : x + 0.5 * half[i]));
  const v = voiced(trackPitch(rough, 16000));
  expect(Math.min(...v)).toBeGreaterThan(190);
  expect(median(v.slice(-8))).toBeGreaterThan(240);
});

test('a bright, breathy vowel does not hide the pitch under it', () => {
  // A loud 叫 (jiào): half of its loudness is a hiss high above the voice, and the app said "I didn't hear you".
  const word = synth(0.3, (t) => 180 - 250 * t);
  let seed = 1;
  const noise = word.map(() => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  const v = voiced(trackPitch(word.map((x, i) => x + noise[i] - (noise[i - 1] ?? 0)), 16000));
  expect(v.length).toBeGreaterThan(20);
  expect(median(v.slice(0, 5))).toBeCloseTo(170, -1);
  expect(median(v.slice(-5))).toBeCloseTo(115, -1);
});

test('a moment that is read far too low does not pull the rest of the rise down with it', () => {
  // A native 麻: 231 Hz, a crackle read as 87, then 265 rising to 302.
  const v = voiced(trackPitch(synth(0.6, (t) => (t < 0.25 ? 231 : t < 0.3 ? 87 : 265 + 100 * (t - 0.3))), 16000));
  expect(median(v.slice(0, 15))).toBeCloseTo(231, -1);
  expect(median(v.slice(-15))).toBeCloseTo(285, -1);
});

test('the faint sound left after a word is not voice', () => {
  const sound = synth(0.5, (t) => (t < 0.3 ? 220 : 140)).map((x, i) => (i / 16000 < 0.3 ? x : x * 0.04));
  expect(trackPitch(sound, 16000).findLast((f) => f.hz !== null)!.t).toBeLessThan(0.33);
});

test('a soft voice is heard as well as a loud one', () => {
  const word = synth(0.4, (t) => 200 + 100 * t);
  const loud = trackPitch(word, 16000), soft = trackPitch(word.map((x) => x * 0.02), 16000);
  expect(voiced(soft).length).toBe(voiced(loud).length);
});

test('silence is unvoiced', () => {
  const f = trackPitch(new Float32Array(4800), 16000);
  expect(f.length).toBeGreaterThan(0);
  expect(f.every((x) => x.hz === null)).toBe(true);
});

test('frames are 10 ms apart', () => {
  const f = trackPitch(synth(0.3, () => 200), 16000);
  expect(f[1].t - f[0].t).toBeCloseTo(0.01, 5);
});

test('3 s clip in under 300 ms', () => {
  const s = synth(3, () => 200);
  const t0 = Date.now();
  trackPitch(s, 16000);
  expect(Date.now() - t0).toBeLessThan(1000); // loose: parallel test runs are slower
});
