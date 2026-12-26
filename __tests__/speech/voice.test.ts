jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => {}),
  getAvailableVoicesAsync: jest.fn(),
  VoiceQuality: { Default: 'Default', Enhanced: 'Enhanced' },
}));

const mockSetAudioMode = jest.fn(async (..._a: unknown[]) => {});
jest.mock('expo-audio', () => ({ setAudioModeAsync: (...a: unknown[]) => mockSetAudioMode(...a) }));

import * as Speech from 'expo-speech';
import { pickVoice, speakParts, speakModel, stopSpeaking, VoiceUnavailable, VoiceDidNotStart, resetVoicesForTests } from '../../src/speech/voice';

const v = (identifier: string, language: string, quality = 'Default') => ({ identifier, name: identifier, language, quality } as any);
const VOICES = [
  v('tingting', 'zh-CN'), v('lili-enh', 'zh-CN', 'Enhanced'), v('sinji', 'zh-HK'),
  v('samantha', 'en-US'), v('daniel', 'en-GB'), v('meijia', 'zh-TW'),
];
const speak = Speech.speak as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  resetVoicesForTests();
  (Speech.getAvailableVoicesAsync as jest.Mock).mockResolvedValue(VOICES);
  speak.mockImplementation((_t: string, o: any) => setImmediate(() => o.onDone?.()));
});

describe('pickVoice', () => {
  test('prefers an Enhanced voice for the language', () => expect(pickVoice(VOICES, 'mandarin')?.identifier).toBe('lili-enh'));
  test('robotic voices come last, whether the id or only the name says so', () => {
    const robotic = [v('com.apple.eloquence.zh-CN.Flo', 'zh-CN'), v('Eddy (Chinese (China mainland))', 'zh-CN')];
    expect(pickVoice([...robotic, v('Tingting', 'zh-CN')], 'mandarin')?.identifier).toBe('Tingting');
    expect(pickVoice([v('Tingting', 'zh-CN'), v('com.apple.voice.premium.zh-CN.Yue', 'zh-CN')], 'mandarin')?.identifier).toMatch(/premium/);
  });
  test('Cantonese uses zh-HK, not zh-TW', () => expect(pickVoice(VOICES, 'cantonese')?.identifier).toBe('sinji'));
  test('English prefers en-US', () => expect(pickVoice(VOICES, 'en')?.identifier).toBe('samantha'));
  test('English falls back to any en-*', () => expect(pickVoice([v('daniel', 'en-GB')], 'en')?.identifier).toBe('daniel'));
  test('Cantonese also matches other ways iOS names Hong Kong / Cantonese voices', () => {
    expect(pickVoice([v('a', 'zh_HK')], 'cantonese')?.identifier).toBe('a');
    expect(pickVoice([v('b', 'yue-Hant-HK')], 'cantonese')?.identifier).toBe('b');
    expect(pickVoice([v('c', 'yue-CN')], 'cantonese')?.identifier).toBe('c');
    expect(pickVoice([v('d', 'zh-TW')], 'cantonese')).toBeNull();
  });
  test('missing Cantonese voice -> null', () => expect(pickVoice([v('tingting', 'zh-CN')], 'cantonese')).toBeNull());
});

test('speakParts speaks each part in order with its own voice, resolving after the last', async () => {
  await speakParts([{ text: 'Not quite.', lang: 'en' }, { text: '妈', lang: 'mandarin' }]);
  expect(speak.mock.calls.map((c) => [c[0], c[1].voice, c[1].language])).toEqual([
    ['Not quite.', 'samantha', 'en-US'],
    ['妈', 'lili-enh', 'zh-CN'],
  ]);
});

test('speakParts waits for each part to finish before the next', async () => {
  const pending: (() => void)[] = [];
  speak.mockImplementation((_t: string, o: any) => pending.push(() => o.onDone()));
  const p = speakParts([{ text: 'a', lang: 'en' }, { text: 'b', lang: 'en' }]);
  await new Promise((r) => setImmediate(r));
  expect(speak).toHaveBeenCalledTimes(1);
  pending.shift()!();
  await new Promise((r) => setImmediate(r));
  expect(speak).toHaveBeenCalledTimes(2);
  pending.shift()!();
  await p;
});

test('missing Cantonese voice -> VoiceUnavailable, nothing spoken', async () => {
  (Speech.getAvailableVoicesAsync as jest.Mock).mockResolvedValue([v('tingting', 'zh-CN'), v('samantha', 'en-US')]);
  await expect(speakModel('詩', 'cantonese')).rejects.toBeInstanceOf(VoiceUnavailable);
  expect(speak).not.toHaveBeenCalled();
});

test('a spoken error rejects', async () => {
  speak.mockImplementation((_t: string, o: any) => setImmediate(() => o.onError(new Error('boom'))));
  await expect(speakModel('妈', 'mandarin')).rejects.toThrow('boom');
});

test('stopping mid-sequence ends it without speaking the rest', async () => {
  const pending: (() => void)[] = [];
  speak.mockImplementation((_t: string, o: any) => pending.push(() => o.onStopped()));
  const p = speakParts([{ text: 'a', lang: 'en' }, { text: 'b', lang: 'en' }]);
  await new Promise((r) => setImmediate(r));
  stopSpeaking();
  pending.shift()!();
  await p;
  expect(speak).toHaveBeenCalledTimes(1);
  expect(Speech.stop).toHaveBeenCalled();
});

test('stopping releases a queued voice that never gets a native callback (button never stuck)', async () => {
  speak.mockImplementation(() => {}); // iOS drops queued utterances on stop without calling back
  const p = speakModel('妈', 'mandarin');
  await new Promise((r) => setImmediate(r));
  stopSpeaking();
  await expect(p).resolves.toBeUndefined();
});

test('slow plays at 0.4x, clearly slower than native; normal speed passes no rate', async () => {
  await speakModel('妈', 'mandarin', { slow: true });
  expect(speak.mock.calls[0][1].rate).toBe(0.4);
  await speakModel('妈', 'mandarin');
  expect(speak.mock.calls[1][1].rate).toBeUndefined();
});

test('the voice plays even with the iPhone on silent (playback audio mode set before speaking)', async () => {
  await speakModel('妈', 'mandarin');
  expect(mockSetAudioMode).toHaveBeenCalledWith({ allowsRecording: false, playsInSilentMode: true });
  expect(mockSetAudioMode.mock.invocationCallOrder[0]).toBeLessThan(speak.mock.invocationCallOrder[0]);
});

test('a voice that never starts gives up after 4 s with a clear error (no endless "Loading…")', async () => {
  jest.useFakeTimers();
  try {
    speak.mockImplementation(() => {}); // iOS never calls back
    const p = speakModel('妈', 'mandarin');
    const caught = p.catch((e) => e);
    await jest.advanceTimersByTimeAsync(4000);
    expect(await caught).toBeInstanceOf(VoiceDidNotStart);
    expect(Speech.stop).toHaveBeenCalled();
  } finally {
    jest.useRealTimers();
  }
});

test('once the voice has started, a long phrase is not cut off by the start timeout', async () => {
  jest.useFakeTimers();
  try {
    let done: () => void = () => {};
    speak.mockImplementation((_t: string, o: any) => { o.onStart?.(); done = o.onDone; });
    const p = speakModel('我也很高兴认识你', 'mandarin');
    await jest.advanceTimersByTimeAsync(6000);
    done();
    await expect(p).resolves.toBeUndefined();
  } finally {
    jest.useRealTimers();
  }
});
