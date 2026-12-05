import { decodeWav } from '../../src/audio/wav';
import { makeWav } from '../helpers/wav';

test('decodes mono PCM16 past extra chunks', () => {
  const { sampleRate, samples } = decodeWav(makeWav([0, 0.5, -0.5]));
  expect(sampleRate).toBe(16000);
  expect(samples).toHaveLength(3);
  [0, 0.5, -0.5].forEach((x, i) => expect(Math.abs(samples[i] - x)).toBeLessThan(2 / 32768));
});

test('rejects stereo', () => {
  expect(() => decodeWav(makeWav([0, 0], 16000, 2))).toThrow('Unsupported WAV');
});

test('rejects non-RIFF data', () => {
  expect(() => decodeWav(new Uint8Array([1, 2, 3, 4]))).toThrow('Unsupported WAV');
});
