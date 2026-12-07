import * as SecureStore from 'expo-secure-store';
import { assessPronunciation, parseAssessment, transcriptOutcome } from '../../src/azure/pronunciation';
import { synthesize, TtsUnavailable } from '../../src/azure/tts';
import { getAzureConfig, saveAzureConfig } from '../../src/azure/keys';
import { base64FromUtf8 } from '../../src/util/base64';

jest.mock('expo-secure-store', () => {
  const store: Record<string, string> = {};
  return {
    getItemAsync: jest.fn(async (k: string) => store[k] ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => { store[k] = v; }),
  };
});
jest.mock('expo-file-system', () => {
  const written = new Set<string>();
  const mod: any = { __failNextWrite: false };
  class File {
    uri: string;
    constructor(...parts: any[]) { this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/'); }
    get exists() { return written.has(this.uri); }
    async write() {
      await Promise.resolve();
      if (mod.__failNextWrite) { mod.__failNextWrite = false; throw new Error('disk full'); }
      written.add(this.uri);
    }
    async move(dest: File) { written.delete(this.uri); written.add(dest.uri); }
    delete() { written.delete(this.uri); }
  }
  class Directory {
    uri: string;
    constructor(...parts: any[]) { this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/'); }
    create() {}
  }
  return Object.assign(mod, { File, Directory, Paths: { cache: { uri: 'file:///cache' } } });
});

const fetchMock = jest.fn();
(global as any).fetch = fetchMock;
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body, arrayBuffer: async () => new ArrayBuffer(4) });
const status = (s: number) => ({ ok: false, status: s, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) });

const fixture = {
  RecognitionStatus: 'Success',
  NBest: [{
    Words: [
      { Word: '你', Offset: 1000000, Duration: 2000000, PronunciationAssessment: { AccuracyScore: 92, ErrorType: 'None' } },
      { Word: '好', Offset: 3000000, Duration: 2500000, PronunciationAssessment: { AccuracyScore: 40, ErrorType: 'Mispronunciation' } },
    ],
  }],
};

beforeEach(async () => {
  fetchMock.mockReset();
  await saveAzureConfig({ speechKey: 'k123', region: 'eastasia' });
});

test('keys round-trip through SecureStore', async () => {
  expect(await getAzureConfig()).toEqual({ speechKey: 'k123', region: 'eastasia' });
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('azure.speechKey', 'k123');
});

test('sends assessment header with reference text and parses per-char results', async () => {
  fetchMock.mockResolvedValue(ok(fixture));
  const r = await assessPronunciation(new Uint8Array([1, 2]), '你好', 'mandarin');
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('https://eastasia.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=zh-CN&format=detailed');
  expect(init.headers['Ocp-Apim-Subscription-Key']).toBe('k123');
  expect(init.headers['Content-Type']).toBe('audio/wav; codecs=audio/pcm; samplerate=16000');
  const pa = JSON.parse(Buffer.from(init.headers['Pronunciation-Assessment'], 'base64').toString('utf8'));
  expect(pa).toMatchObject({ ReferenceText: '你好', GradingSystem: 'HundredMark', Granularity: 'Phoneme', Dimension: 'Comprehensive' });
  expect(r).toEqual({
    ok: true,
    perSyllable: [
      { accuracy: 92, errorType: 'None', start: 0.1, end: 0.3 },
      { accuracy: 40, errorType: 'Mispronunciation', start: 0.3, end: 0.55 },
    ],
    timestamps: [{ start: 0.1, end: 0.3 }, { start: 0.3, end: 0.55 }],
  });
});

test('multi-character words are split per character', () => {
  const r = parseAssessment({ NBest: [{ Words: [{ Word: '谢谢', Offset: 0, Duration: 4000000, PronunciationAssessment: { AccuracyScore: 80, ErrorType: 'None' } }] }] }, 2);
  expect(r.perSyllable.map((s) => s.accuracy)).toEqual([80, 80]);
  expect(r.timestamps).toEqual([{ start: 0, end: 0.2 }, { start: 0.2, end: 0.4 }]);
});

test('missing characters are padded as omissions, insertions skipped', () => {
  const r = parseAssessment({ NBest: [{ Words: [
    { Word: '啊', PronunciationAssessment: { AccuracyScore: 0, ErrorType: 'Insertion' } },
    { Word: '你', Offset: 0, Duration: 1000000, PronunciationAssessment: { AccuracyScore: 90, ErrorType: 'None' } },
  ] }] }, 2);
  expect(r.perSyllable[1]).toEqual({ accuracy: 0, errorType: 'Omission' });
  expect(r.timestamps).toBeUndefined();
});

test('Cantonese uses zh-HK', async () => {
  fetchMock.mockResolvedValue(ok(fixture));
  await assessPronunciation(new Uint8Array([1]), '你好', 'cantonese');
  expect(fetchMock.mock.calls[0][0]).toContain('language=zh-HK');
});

test.each([[401, 'auth'], [403, 'auth'], [429, 'quota'], [500, 'error']])('HTTP %d -> %s', async (code, reason) => {
  fetchMock.mockResolvedValue(status(code));
  expect(await assessPronunciation(new Uint8Array([1]), '你', 'mandarin')).toEqual({ ok: false, reason });
});

test('400 for Cantonese and fallback also 400 -> unsupported', async () => {
  fetchMock.mockResolvedValue(status(400));
  expect(await assessPronunciation(new Uint8Array([1]), '你', 'cantonese')).toEqual({ ok: false, reason: 'unsupported' });
});

test('network failure -> offline', async () => {
  fetchMock.mockRejectedValue(new TypeError('Network request failed'));
  expect(await assessPronunciation(new Uint8Array([1]), '你', 'mandarin')).toEqual({ ok: false, reason: 'offline' });
});

test('no config -> no-key', async () => {
  await saveAzureConfig({ speechKey: '', region: '' });
  expect(await assessPronunciation(new Uint8Array([1]), '你', 'mandarin')).toEqual({ ok: false, reason: 'no-key' });
  expect(fetchMock).not.toHaveBeenCalled();
});

test('synthesize caches by SSML', async () => {
  fetchMock.mockResolvedValue(ok({}));
  const ssml = '<speak>你好</speak>';
  const a = await synthesize(ssml);
  const b = await synthesize(ssml);
  expect(a).toBe(b);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('https://eastasia.tts.speech.microsoft.com/cognitiveservices/v1');
  expect(init.headers['X-Microsoft-OutputFormat']).toBe('audio-24khz-48kbitrate-mono-mp3');
});

test('synthesize failure throws TtsUnavailable', async () => {
  fetchMock.mockResolvedValue(status(429));
  await expect(synthesize('<speak>x</speak>')).rejects.toBeInstanceOf(TtsUnavailable);
});

test('base64FromUtf8 handles Chinese', () => {
  expect(Buffer.from(base64FromUtf8('你好 ok'), 'base64').toString('utf8')).toBe('你好 ok');
});

test('I4: request enables miscue detection', async () => {
  fetchMock.mockResolvedValue(ok(fixture));
  await assessPronunciation(new Uint8Array([1]), '你好', 'mandarin');
  const pa = JSON.parse(Buffer.from(fetchMock.mock.calls[0][1].headers['Pronunciation-Assessment'], 'base64').toString('utf8'));
  expect(pa.EnableMiscue).toBe(true);
});

test('I4: any omission drops timestamps so segmentation does not trust them', () => {
  const r = parseAssessment({ NBest: [{ Words: [
    { Word: '你', Offset: 0, Duration: 1000000, PronunciationAssessment: { AccuracyScore: 90, ErrorType: 'None' } },
    { Word: '好', Offset: 1000000, Duration: 1000000, PronunciationAssessment: { AccuracyScore: 0, ErrorType: 'Omission' } },
  ] }] }, 2);
  expect(r.timestamps).toBeUndefined();
});

test('I5: a failed cache write is not left behind as a cached file', async () => {
  const fs = require('expo-file-system');
  fs.__failNextWrite = true;
  fetchMock.mockResolvedValue(ok({}));
  await expect(synthesize('<speak>broken</speak>')).rejects.toBeInstanceOf(TtsUnavailable);
  fetchMock.mockClear();
  fetchMock.mockResolvedValue(ok({}));
  await synthesize('<speak>broken</speak>');
  expect(fetchMock).toHaveBeenCalledTimes(1); // fetched again, not served from a broken cache
});

const pass = { accuracy: 100, errorType: 'None' };
const miss = { accuracy: 0, errorType: 'Mispronunciation' };

test('transcriptOutcome exact match (punctuation ignored) passes every char', () => {
  expect(transcriptOutcome('你好。', '你好')).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好' });
});
test('transcriptOutcome same length marks only the wrong char', () => {
  expect(transcriptOutcome('你 老', '你好')).toEqual({ ok: true, perSyllable: [pass, miss], heard: '你老' });
});
test('transcriptOutcome different length fails every char', () => {
  expect(transcriptOutcome('你', '你好')).toEqual({ ok: true, perSyllable: [miss, miss], heard: '你' });
});

test('Cantonese 400 falls back to plain speech-to-text without the assessment header', async () => {
  fetchMock
    .mockResolvedValueOnce(status(400))
    .mockResolvedValueOnce(ok({ RecognitionStatus: 'Success', DisplayText: '你好。' }));
  expect(await assessPronunciation(new Uint8Array([1]), '你好', 'cantonese')).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好' });
  const [url, init] = fetchMock.mock.calls[1];
  expect(url).toContain('language=zh-HK');
  expect(init.headers['Pronunciation-Assessment']).toBeUndefined();
});

test('Cantonese fallback that recognises nothing fails every char', async () => {
  fetchMock
    .mockResolvedValueOnce(status(400))
    .mockResolvedValueOnce(ok({ RecognitionStatus: 'NoMatch' }));
  expect(await assessPronunciation(new Uint8Array([1]), '你好', 'cantonese')).toEqual({ ok: true, perSyllable: [miss, miss], heard: '' });
});

test('Cantonese fallback network failure -> offline', async () => {
  fetchMock.mockResolvedValueOnce(status(400)).mockRejectedValueOnce(new TypeError('Network request failed'));
  expect(await assessPronunciation(new Uint8Array([1]), '你', 'cantonese')).toEqual({ ok: false, reason: 'offline' });
});
