import { act, renderHook } from '@testing-library/react-native';

jest.mock('../../src/audio/play', () => ({ stopPlayback: jest.fn() }));
jest.mock('../../src/speech/voice', () => ({ stopSpeaking: jest.fn() }));

import { useRecorder } from '../../src/audio/useRecorder.web';
import { isPlaying, MIC } from '../../src/speech/nowPlaying';

const track = { stop: jest.fn() };
let resume: () => Promise<void>;
const node = { port: {}, connect: () => node };
class FakeContext {
  audioWorklet = { addModule: async () => {} };
  resume = () => resume();
  close = async () => {};
  createMediaStreamSource = () => node;
}
beforeAll(() => {
  Object.assign(globalThis, { AudioContext: FakeContext, AudioWorkletNode: function AudioWorkletNode() { return node; } });
  Object.assign(navigator, { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) } });
});

test('a microphone that never starts (a call, Siri) is given up on and switched off, and trying again works', async () => {
  jest.useFakeTimers();
  const { result } = await renderHook(() => useRecorder());
  resume = () => new Promise(() => {});
  const failed = expect(result.current.start()).rejects.toThrow();
  expect(isPlaying(MIC)).toBe(true); // nothing may start playing while it opens
  await jest.advanceTimersByTimeAsync(5000);
  await failed;
  expect(track.stop).toHaveBeenCalled();
  expect(isPlaying(MIC)).toBe(false);

  resume = async () => {};
  await act(() => result.current.start());
  expect(result.current.recording).toBe(true);
  jest.useRealTimers();
});
