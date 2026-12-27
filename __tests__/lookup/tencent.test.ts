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
const mockCompletion = jest.fn(async (_p: { messages: { content: string }[] }): Promise<{ text: string; truncated?: boolean; stopped_limit?: boolean }> => ({ text: ' 你好 ' }));
const mockContext = { completion: mockCompletion, stopCompletion: jest.fn(async () => {}), release: jest.fn(async () => {}) };
const mockInit = jest.fn(async (_p: unknown) => mockContext);
jest.mock('llama.rn', () => ({ initLlama: (p: unknown) => mockInit(p) }));

import { closeTencent, downloadTencent, tencentTranslation, tencentReady } from '../../src/lookup/tencent';

beforeEach(async () => {
  await closeTencent();
  jest.clearAllMocks();
  [mockSize, mockSaved, mockSpace] = [0, BYTES, 1e10];
});

test('downloads one exact version, shows progress, and stays out of the iCloud backup', async () => {
  const seen: number[] = [];
  await downloadTencent((p) => seen.push(p));
  expect(mockTask.mock.calls[0][0]).toMatch(/^https:\/\/huggingface\.co\/tencent\/.*\/resolve\/[0-9a-f]{40}\//);
  expect(seen).toEqual([50]);
  expect(mockKeep).toHaveBeenCalledWith('file:///docs/hy-mt3.gguf');
  expect(tencentReady()).toBe(true);
});

test('a download that isn’t the whole file is deleted, never used', async () => {
  mockSaved = 1000;
  await expect(downloadTencent(() => {})).rejects.toThrow('incomplete');
  expect(mockDelete).toHaveBeenCalled();
  expect(tencentReady()).toBe(false);
});

test('doesn’t start when the phone is nearly full', async () => {
  mockSpace = BYTES;
  await expect(downloadTencent(() => {})).rejects.toThrow('no-space');
  expect(mockTask).not.toHaveBeenCalled();
});

test('loads once for every language, one at a time, and frees its memory on close', async () => {
  expect(await Promise.all((['mandarin', 'cantonese', 'english'] as const).map((into) => tencentTranslation('hi', into)))).toEqual(['你好', '你好', '你好']);
  expect(mockInit).toHaveBeenCalledTimes(1);
  expect(mockCompletion.mock.calls[0][0].messages[0].content).toMatch(/into Chinese\.[^]*\n\nhi$/);
  expect(mockCompletion.mock.calls[1][0].messages[0].content).toMatch(/into Cantonese\./);
  expect(mockCompletion.mock.calls[2][0].messages[0].content).toMatch(/into English\./);
  await closeTencent();
  expect(mockContext.release).toHaveBeenCalledTimes(1);
});

test('closed halfway: the half answer isn’t used, and the next search works', async () => {
  let stop = () => {};
  mockCompletion.mockImplementationOnce(() => new Promise((r) => { stop = () => r({ text: '你' }); }));
  mockContext.stopCompletion.mockImplementationOnce(async () => stop());
  const half = expect(tencentTranslation('hello', 'mandarin')).rejects.toThrow('closed');
  await new Promise((r) => setTimeout(r, 0));
  await closeTencent();
  await half;
  expect(await tencentTranslation('hello', 'mandarin')).toBe('你好');
  expect(mockInit).toHaveBeenCalledTimes(2);
});

test('closed while an answer never comes back: the next search still works', async () => {
  mockCompletion.mockImplementationOnce(() => new Promise(() => {}));
  void tencentTranslation('hello', 'mandarin');
  await new Promise((r) => setTimeout(r, 0));
  await closeTencent();
  expect(await tencentTranslation('hello', 'mandarin')).toBe('你好');
});

test('a failed start is tried again next time', async () => {
  mockInit.mockRejectedValueOnce(new Error('no memory'));
  await expect(tencentTranslation('hi', 'mandarin')).rejects.toThrow('no memory');
  expect(await tencentTranslation('hi', 'mandarin')).toBe('你好');
});

test('a text too long for it fails, rather than losing the end', async () => {
  for (const cut of [{ stopped_limit: true }, { truncated: true }]) {
    mockCompletion.mockResolvedValueOnce({ text: 'Only the first half', ...cut });
    await expect(tencentTranslation('很长的一段话', 'english')).rejects.toThrow('too long');
  }
  expect(await tencentTranslation('你好', 'english')).toBe('你好');
});
