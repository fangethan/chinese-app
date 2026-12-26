const BYTES = 1_348_432_160;
let mockSize = 0;
let mockSaved = BYTES;
let mockSpace = 1e10;
const mockDelete = jest.fn(() => { mockSize = 0; });
const mockTask = jest.fn();
jest.mock('expo-file-system', () => ({
  Paths: { document: 'file:///docs', get availableDiskSpace() { return mockSpace; } },
  File: class {
    uri = 'file:///docs/hy-mt3.gguf';
    get size() { return mockSize; }
    get exists() { return mockSize > 0; }
    delete = mockDelete;
    static createDownloadTask(url: string, _to: unknown, o: { onProgress: (p: { bytesWritten: number }) => void }) {
      mockTask(url);
      return { downloadAsync: async () => { o.onProgress({ bytesWritten: mockSaved / 2 }); mockSize = mockSaved; } };
    }
  },
}));
const mockKeep = jest.fn();
jest.mock('../../modules/sheng-ocr', () => ({ keepOutOfBackup: (u: string) => mockKeep(u) }));
const mockCompletion = jest.fn(async (_p: { messages: { content: string }[] }) => ({ text: ' 你好 ' }));
const mockContext = { completion: mockCompletion, stopCompletion: jest.fn(async () => {}), release: jest.fn(async () => {}) };
const mockInit = jest.fn(async (_p: unknown) => mockContext);
jest.mock('llama.rn', () => ({ initLlama: (p: unknown) => mockInit(p) }));

import { closeSecondTranslator, downloadSecondTranslator, secondTranslation, secondTranslatorReady } from '../../src/lookup/secondTranslator';

beforeEach(async () => {
  await closeSecondTranslator();
  jest.clearAllMocks();
  [mockSize, mockSaved, mockSpace] = [0, BYTES, 1e10];
});

test('downloads one exact version, shows progress, and stays out of the iCloud backup', async () => {
  const seen: number[] = [];
  await downloadSecondTranslator((p) => seen.push(p));
  expect(mockTask.mock.calls[0][0]).toMatch(/^https:\/\/huggingface\.co\/tencent\/.*\/resolve\/[0-9a-f]{40}\//);
  expect(seen).toEqual([50]);
  expect(mockKeep).toHaveBeenCalledWith('file:///docs/hy-mt3.gguf');
  expect(secondTranslatorReady()).toBe(true);
});

test('a download that isn’t the whole file is deleted, never used', async () => {
  mockSaved = 1000;
  await expect(downloadSecondTranslator(() => {})).rejects.toThrow('incomplete');
  expect(mockDelete).toHaveBeenCalled();
  expect(secondTranslatorReady()).toBe(false);
});

test('doesn’t start when the phone is nearly full', async () => {
  mockSpace = BYTES;
  await expect(downloadSecondTranslator(() => {})).rejects.toThrow('no-space');
  expect(mockTask).not.toHaveBeenCalled();
});

test('loads once for both languages, one at a time, and frees its memory on close', async () => {
  expect(await Promise.all([secondTranslation('hi', 'mandarin'), secondTranslation('hi', 'cantonese')])).toEqual(['你好', '你好']);
  expect(mockInit).toHaveBeenCalledTimes(1);
  expect(mockCompletion.mock.calls[0][0].messages[0].content).toMatch(/into Chinese\.[^]*\n\nhi$/);
  expect(mockCompletion.mock.calls[1][0].messages[0].content).toMatch(/into Cantonese\./);
  await closeSecondTranslator();
  expect(mockContext.release).toHaveBeenCalledTimes(1);
});

test('closed halfway: the half answer isn’t used, and the next search works', async () => {
  let stop = () => {};
  mockCompletion.mockImplementationOnce(() => new Promise((r) => { stop = () => r({ text: '你' }); }));
  mockContext.stopCompletion.mockImplementationOnce(async () => stop());
  const half = expect(secondTranslation('hello', 'mandarin')).rejects.toThrow('closed');
  await new Promise((r) => setTimeout(r, 0));
  await closeSecondTranslator();
  await half;
  expect(await secondTranslation('hello', 'mandarin')).toBe('你好');
  expect(mockInit).toHaveBeenCalledTimes(2);
});

test('closed while an answer never comes back: the next search still works', async () => {
  mockCompletion.mockImplementationOnce(() => new Promise(() => {}));
  void secondTranslation('hello', 'mandarin');
  await new Promise((r) => setTimeout(r, 0));
  await closeSecondTranslator();
  expect(await secondTranslation('hello', 'mandarin')).toBe('你好');
});

test('a failed start is tried again next time', async () => {
  mockInit.mockRejectedValueOnce(new Error('no memory'));
  await expect(secondTranslation('hi', 'mandarin')).rejects.toThrow('no memory');
  expect(await secondTranslation('hi', 'mandarin')).toBe('你好');
});
