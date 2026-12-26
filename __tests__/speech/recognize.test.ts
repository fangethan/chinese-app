jest.mock('expo-speech-recognition', () => {
  const listeners = new Map<string, Set<(e: any) => void>>();
  const mod = {
    addListener: jest.fn((ev: string, cb: (e: any) => void) => {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev)!.add(cb);
      return { remove: () => listeners.get(ev)!.delete(cb) };
    }),
    start: jest.fn(),
    abort: jest.fn(() => {
      setTimeout(() => {
        [...(listeners.get('error') ?? [])].forEach((cb) => cb({ error: 'aborted', message: '' }));
        [...(listeners.get('end') ?? [])].forEach((cb) => cb(null));
      }, 5);
    }),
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
/** Wait until checkSounds has actually started native recognition (it first waits out the previous run). */
async function started(n: number) {
  for (let i = 0; i < 300 && mod.start.mock.calls.length < n; i++) await new Promise((r) => setTimeout(r, 10));
}

// Let any aborted run's native end arrive before the next test starts.
afterEach(() => new Promise((r) => setTimeout(r, 30)));

beforeEach(() => {
  jest.clearAllMocks();
  mod.requestSpeechRecognizerPermissionsAsync.mockResolvedValue({ granted: true });
});

async function run(emit: () => void, ref = '你好', lang: 'mandarin' | 'cantonese' = 'mandarin') {
  const before = mod.start.mock.calls.length;
  const p = checkSounds('file:///rec.wav', ref, lang);
  await started(before + 1);
  emit();
  return p;
}

const finalOnly = (transcript: string) => rec.__emit('result', { isFinal: true, results: [{ transcript, confidence: 0.9, segments: [] }] });
const final = (transcript: string) => { finalOnly(transcript); rec.__emit('end'); };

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
  expect(await run(() => final('你好。'))).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好', raw: '你好。' });
});

test('a same-sounding character passes (tones are judged from pitch), and what was heard is kept', async () => {
  expect(await run(() => final('是'), '事', 'cantonese')).toEqual({ ok: true, perSyllable: [pass], heard: '是', raw: expect.any(String) });
});

test('partial results are ignored until the final one', async () => {
  const p = checkSounds('file:///rec.wav', '你好', 'mandarin');
  await started(1);
  rec.__emit('result', { isFinal: false, results: [{ transcript: '你', confidence: 0, segments: [] }] });
  final('你好');
  expect(await p).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好', raw: expect.any(String) });
});

test('several final segments (a pause mid-phrase) are joined before checking', async () => {
  const p = checkSounds('file:///rec.wav', '我很好', 'mandarin');
  await started(1);
  finalOnly('我');
  finalOnly(' 很好');
  rec.__emit('end');
  expect(await p).toEqual({ ok: true, perSyllable: [pass, pass, pass], heard: '我很好', raw: expect.any(String) });
});

test('a late end from the previous run cannot resolve the next run', async () => {
  const first = checkSounds('file:///a.wav', '你好', 'mandarin');
  await started(1);
  const second = checkSounds('file:///b.wav', '你好', 'mandarin');
  expect(await first).toEqual({ ok: false, reason: 'error' });
  // the old run's aborted/end events fire after a tick; only then does the new run start
  await started(2);
  expect(mod.start).toHaveBeenCalledTimes(2);
  final('你好');
  expect(await second).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好', raw: expect.any(String) });
});

test('start throwing resolves error and leaves no listeners', async () => {
  mod.start.mockImplementationOnce(() => { throw new Error('bad options'); });
  expect(await checkSounds('file:///rec.wav', '你好', 'mandarin')).toEqual({ ok: false, reason: 'error' });
  await new Promise((r) => setTimeout(r, 20));
  expect(rec.__count()).toBe(0);
});

test('nomatch fails every char', async () => {
  expect(await run(() => rec.__emit('nomatch'))).toEqual({ ok: true, perSyllable: [miss, miss], heard: '', raw: expect.any(String) });
});

test('end without any result fails every char', async () => {
  expect(await run(() => rec.__emit('end'))).toEqual({ ok: true, perSyllable: [miss, miss], heard: '', raw: expect.any(String) });
});

test.each([
  ['network', { ok: false, reason: 'offline' }],
  ['service-not-allowed', { ok: false, reason: 'unavailable' }],
])('error %s, and the on-phone retry fails too, maps to %j', async (code, outcome) => {
  const p = run(() => rec.__emit('error', { error: code, message: '' }));
  await started(2);
  rec.__emit('error', { error: 'language-not-supported', message: '' });
  expect(await p).toEqual(outcome);
});

test('offline: retries with Apple’s on-phone recognizer, and uses what it heard', async () => {
  const p = run(() => rec.__emit('error', { error: 'network', message: '' }));
  await started(2);
  expect(mod.start.mock.calls[0][0].requiresOnDeviceRecognition).toBe(false);
  expect(mod.start.mock.calls[1][0].requiresOnDeviceRecognition).toBe(true);
  final('你好');
  expect(await p).toMatchObject({ ok: true, heard: '你好' });
});

test.each([
  ['not-allowed', { ok: false, reason: 'not-allowed' }],
  ['language-not-supported', { ok: false, reason: 'unsupported' }],
  ['busy', { ok: false, reason: 'error' }],
  ['unknown', { ok: false, reason: 'error' }],
])('error %s maps to %j', async (code, outcome) => {
  expect(await run(() => rec.__emit('error', { error: code, message: '' }))).toEqual(outcome);
});

test.each(['no-speech', 'speech-timeout'])('error %s = nothing heard, fails every char', async (code) => {
  expect(await run(() => rec.__emit('error', { error: code, message: '' }))).toEqual({ ok: true, perSyllable: [miss, miss], heard: '', raw: expect.any(String) });
});

test('speech permission denied -> not-allowed, recognition never starts', async () => {
  mod.requestSpeechRecognizerPermissionsAsync.mockResolvedValue({ granted: false });
  expect(await checkSounds('file:///rec.wav', '你好', 'mandarin')).toEqual({ ok: false, reason: 'not-allowed' });
  expect(mod.start).not.toHaveBeenCalled();
});


test('all listeners are removed once a run finishes', async () => {
  await run(() => final('你好'));
  expect(rec.__count()).toBe(0);
});

test('after a timeout, the run waits for the native end before the next run starts', async () => {
  const p = checkSounds('file:///rec.wav', '你好', 'mandarin', 30);
  await started(1);
  expect(await p).toEqual({ ok: false, reason: 'error' });
  expect(mod.abort).toHaveBeenCalled();
  const next = checkSounds('file:///b.wav', '你好', 'mandarin');
  await started(2);
  final('你好');
  expect(await next).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好', raw: expect.any(String) });
});

