import { act, renderHook } from '@testing-library/react-native';

const mockRecorder = {
  uri: 'file:///rec.wav' as string | null,
  prepareToRecordAsync: jest.fn(async () => {}),
  record: jest.fn(),
  stop: jest.fn(async () => {}),
};
const mockSetAudioMode = jest.fn(async (_: unknown) => {});
jest.mock('expo-audio', () => ({
  AudioQuality: { MAX: 127 },
  IOSOutputFormat: { LINEARPCM: 'lpcm' },
  useAudioRecorder: () => mockRecorder,
  getRecordingPermissionsAsync: async () => ({ granted: true, canAskAgain: true }),
  requestRecordingPermissionsAsync: async () => ({ granted: true }),
  setAudioModeAsync: (m: unknown) => mockSetAudioMode(m),
}));
const mockStopPlayback = jest.fn();
jest.mock('../../src/audio/play', () => ({ stopPlayback: () => mockStopPlayback() }));
const mockStopSpeaking = jest.fn();
jest.mock('../../src/speech/voice', () => ({ stopSpeaking: () => mockStopSpeaking() }));

import { useRecorder } from '../../src/audio/useRecorder';
import { isPlaying, MIC } from '../../src/speech/nowPlaying';

beforeEach(() => { jest.clearAllMocks(); mockRecorder.stop.mockImplementation(async () => {}); });

test('I6: unmounting while recording stops and restores playback mode', async () => {
  const { result, unmount } = await renderHook(() => useRecorder());
  await act(async () => { await result.current.start(); });
  await act(async () => { unmount(); });
  expect(mockRecorder.stop).toHaveBeenCalled();
  expect(mockSetAudioMode).toHaveBeenLastCalledWith({ allowsRecording: false, playsInSilentMode: true });
});

test('starting a recording stops any audio that is playing', async () => {
  const { result } = await renderHook(() => useRecorder());
  await act(async () => { await result.current.start(); });
  expect(mockStopPlayback).toHaveBeenCalled();
});

test('starting a recording stops any voice that is speaking', async () => {
  const { result } = await renderHook(() => useRecorder());
  await act(async () => { await result.current.start(); });
  expect(mockStopSpeaking).toHaveBeenCalled();
});

test('double tap on start only prepares once', async () => {
  const { result } = await renderHook(() => useRecorder());
  await act(async () => { await Promise.all([result.current.start(), result.current.start()]); });
  expect(mockRecorder.prepareToRecordAsync).toHaveBeenCalledTimes(1);
});

test('stop resets audio mode even if the recorder throws', async () => {
  const { result } = await renderHook(() => useRecorder());
  await act(async () => { await result.current.start(); });
  mockRecorder.stop.mockRejectedValueOnce(new Error('boom'));
  await act(async () => { await expect(result.current.stop()).rejects.toThrow('boom'); });
  expect(mockSetAudioMode).toHaveBeenLastCalledWith({ allowsRecording: false, playsInSilentMode: true });
});

test('the microphone holds the sound from the moment it’s asked to start, until it stops, fails or the screen closes', async () => {
  const { result, unmount } = await renderHook(() => useRecorder());
  let held = false;
  mockRecorder.prepareToRecordAsync.mockImplementationOnce(async () => { held = isPlaying(MIC); });
  await act(async () => { await result.current.start(); });
  expect(held).toBe(true);
  expect(isPlaying(MIC)).toBe(true);
  await act(async () => { await result.current.stop(); });
  expect(isPlaying(MIC)).toBe(false);
  mockRecorder.prepareToRecordAsync.mockRejectedValueOnce(new Error('busy'));
  await act(async () => { await expect(result.current.start()).rejects.toThrow('busy'); });
  expect(isPlaying(MIC)).toBe(false);
  await act(async () => { await result.current.start(); });
  await act(async () => { unmount(); });
  expect(isPlaying(MIC)).toBe(false);
});
