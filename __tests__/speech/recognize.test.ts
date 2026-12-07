jest.mock('expo-speech-recognition', () => {
  const listeners = new Map<string, Set<(e: any) => void>>();
  const mod = {
    addListener: jest.fn((ev: string, cb: (e: any) => void) => {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev)!.add(cb);
      return { remove: () => listeners.get(ev)!.delete(cb) };
    }),
    start: jest.fn(),
    abort: jest.fn(),
    requestSpeechRecognizerPermissionsAsync: jest.fn(async () => ({ granted: true })),
  };
  return {
    ExpoSpeechRecognitionModule: mod,
    __emit: (ev: string, payload?: unknown) => [...(listeners.get(ev) ?? [])].forEach((cb) => cb(payload)),
    __count: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
  };
});

import { checkSounds } from '../../src/speech/recognize';

const rec = jest.requireMock('expo-speech-recognition');
const mod = rec.ExpoSpeechRecognitionModule;
const pass = { accuracy: 100, errorType: 'None' };
const miss = { accuracy: 0, errorType: 'Mispronunciation' };
const flush = () => new Promise((r) => setImmediate(r));

beforeEach(() => {
  jest.clearAllMocks();
  mod.requestSpeechRecognizerPermissionsAsync.mockResolvedValue({ granted: true });
});

async function run(emit: () => void, ref = '你好', lang: 'mandarin' | 'cantonese' = 'mandarin') {
  const p = checkSounds('file:///rec.wav', ref, lang);
  await flush();
  emit();
  return p;
}

const final = (transcript: string) => rec.__emit('result', { isFinal: true, results: [{ transcript, confidence: 0.9, segments: [] }] });

test('starts Apple recognition on the recorded file, strict options, never contextualStrings', async () => {
  await run(() => final('你好'), '你好', 'cantonese');
  const opts = mod.start.mock.calls[0][0];
  expect(opts).toMatchObject({ lang: 'zh-HK', audioSource: { uri: 'file:///rec.wav' }, maxAlternatives: 1, addsPunctuation: false });
  expect(opts.contextualStrings).toBeUndefined();
});

test('Mandarin uses zh-CN', async () => {
  await run(() => final('你好'));
  expect(mod.start.mock.calls[0][0].lang).toBe('zh-CN');
});

test('exact transcript passes every char', async () => {
  expect(await run(() => final('你好。'))).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好' });
});

test('homophone fails, and what was heard is kept', async () => {
  expect(await run(() => final('是'), '事', 'cantonese')).toEqual({ ok: true, perSyllable: [miss], heard: '是' });
});

test('partial results are ignored until the final one', async () => {
  const p = checkSounds('file:///rec.wav', '你好', 'mandarin');
  await flush();
  rec.__emit('result', { isFinal: false, results: [{ transcript: '你', confidence: 0, segments: [] }] });
  final('你好');
  expect(await p).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好' });
});

test('nomatch fails every char', async () => {
  expect(await run(() => rec.__emit('nomatch'))).toEqual({ ok: true, perSyllable: [miss, miss], heard: '' });
});

test('end without any result fails every char', async () => {
  expect(await run(() => rec.__emit('end'))).toEqual({ ok: true, perSyllable: [miss, miss], heard: '' });
});

test.each([
  ['network', { ok: false, reason: 'offline' }],
  ['not-allowed', { ok: false, reason: 'not-allowed' }],
  ['service-not-allowed', { ok: false, reason: 'not-allowed' }],
  ['language-not-supported', { ok: false, reason: 'unsupported' }],
  ['busy', { ok: false, reason: 'error' }],
  ['unknown', { ok: false, reason: 'error' }],
])('error %s maps to %j', async (code, outcome) => {
  expect(await run(() => rec.__emit('error', { error: code, message: '' }))).toEqual(outcome);
});

test.each(['no-speech', 'speech-timeout'])('error %s = nothing heard, fails every char', async (code) => {
  expect(await run(() => rec.__emit('error', { error: code, message: '' }))).toEqual({ ok: true, perSyllable: [miss, miss], heard: '' });
});

test('speech permission denied -> not-allowed, recognition never starts', async () => {
  mod.requestSpeechRecognizerPermissionsAsync.mockResolvedValue({ granted: false });
  expect(await checkSounds('file:///rec.wav', '你好', 'mandarin')).toEqual({ ok: false, reason: 'not-allowed' });
  expect(mod.start).not.toHaveBeenCalled();
});

test('no event within the timeout -> aborts and reports error', async () => {
  jest.useFakeTimers();
  try {
    const p = checkSounds('file:///rec.wav', '你好', 'mandarin', 1000);
    await Promise.resolve(); await Promise.resolve();
    jest.advanceTimersByTime(1000);
    expect(await p).toEqual({ ok: false, reason: 'error' });
    expect(mod.abort).toHaveBeenCalled();
  } finally {
    jest.useRealTimers();
  }
});

test('all listeners are removed once a run finishes', async () => {
  await run(() => final('你好'));
  expect(rec.__count()).toBe(0);
});

test('a new run aborts one still in progress', async () => {
  const first = checkSounds('file:///a.wav', '你好', 'mandarin');
  await flush();
  const second = checkSounds('file:///b.wav', '你好', 'mandarin');
  await flush();
  expect(mod.abort).toHaveBeenCalled();
  expect(await first).toEqual({ ok: false, reason: 'error' });
  final('你好');
  expect(await second).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好' });
});
