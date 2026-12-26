import { encodeWav } from '../../src/audio/encodeWav';
import { decodeWav } from '../../src/audio/wav';

test('the web recording is a WAV the tone check can read back, with loud peaks clipped', () => {
  const { sampleRate, samples } = decodeWav(encodeWav(Float32Array.from([0, 0.5, -0.5, 2]), 16000));
  expect(sampleRate).toBe(16000);
  [0, 0.5, -0.5, 1].forEach((x, i) => expect(samples[i]).toBeCloseTo(x, 3));
});
