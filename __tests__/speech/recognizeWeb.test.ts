let mockDownloaded = true;
jest.mock('../../src/offline/wordCheck.web', () => ({ wordCheckOffline: async () => mockDownloaded }));
jest.mock('../../src/audio/readRecording', () => ({
  readRecording: async () => jest.requireActual('../../src/audio/encodeWav').encodeWav(new Float32Array(160), 16000),
}));

import { checkSounds, prepareCheck } from '../../src/speech/recognize.web';

/** Stands in for public/wordCheck.js: records its setup, then answers each recording. */
class FakeWorker {
  static all: FakeWorker[] = [];
  static answer: { text?: string; error?: string } | null = { text: '' };
  setup: { language: string } | null = null;
  terminated = false;
  constructor() { FakeWorker.all.push(this); }
  postMessage(data: any, ports?: MessagePort[]) {
    if (!ports) { this.setup = data; return; }
    if (FakeWorker.answer) ports[0].postMessage(FakeWorker.answer);
    ports[0].close();
  }
  terminate() { this.terminated = true; }
}
beforeAll(() => { (globalThis as any).Worker = FakeWorker; });
beforeEach(() => { mockDownloaded = true; });

test('before the word check is downloaded, says so instead of judging the sounds', async () => {
  mockDownloaded = false;
  expect(await checkSounds('blob:1', '你好', 'mandarin')).toEqual({ ok: false, reason: 'not-downloaded' });
  await prepareCheck('mandarin');
  expect(FakeWorker.all).toHaveLength(0);
});

test('getting ready loads the recognizer, and the first check uses that one', async () => {
  await prepareCheck('mandarin');
  expect(FakeWorker.all.map((w) => w.setup?.language)).toEqual(['zh']);
  FakeWorker.answer = { text: '你好' };
  expect(await checkSounds('blob:1', '你好', 'mandarin')).toMatchObject({ ok: true, heard: '你好' });
  expect(FakeWorker.all).toHaveLength(1);
});

test('one recognizer is kept per language, and only one is ever loaded', async () => {
  FakeWorker.answer = { text: '你好' };
  expect(await checkSounds('blob:1', '你好', 'mandarin')).toMatchObject({ ok: true, heard: '你好' });
  await checkSounds('blob:2', '你好', 'mandarin');
  expect(FakeWorker.all.map((w) => w.setup?.language)).toEqual(['zh']);
  FakeWorker.answer = { text: '唔该' };
  const canto = await checkSounds('blob:3', '唔該', 'cantonese');
  expect(canto.ok && canto.perSyllable.every((s) => s.errorType === 'None')).toBe(true);
  expect(FakeWorker.all.map((w) => [w.setup?.language, w.terminated])).toEqual([['zh', true], ['yue', false]]);
});

test('a recognizer that fails or stops answering is replaced on the next try', async () => {
  FakeWorker.answer = { error: 'out of memory' };
  expect(await checkSounds('blob:1', '唔該', 'cantonese')).toEqual({ ok: false, reason: 'error' });
  expect(FakeWorker.all.at(-1)!.terminated).toBe(true);
  FakeWorker.answer = null;
  expect(await checkSounds('blob:1', '唔該', 'cantonese', 20)).toEqual({ ok: false, reason: 'error' });
  FakeWorker.answer = { text: '唔該' };
  expect(await checkSounds('blob:1', '唔該', 'cantonese')).toMatchObject({ ok: true });
});
