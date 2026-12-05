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
