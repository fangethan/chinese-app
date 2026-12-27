jest.setTimeout(30000);
import { renderRouter } from 'expo-router/testing-library';

jest.mock('expo-file-system', () => {
  const files = new Map<string, string>();
  class File {
    uri: string;
    constructor(...parts: any[]) { this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/'); }
    write(c: string) { files.set(this.uri, c); }
  }
  return { File, Paths: { document: { uri: 'file:///doc' } }, __files: files };
});
let mockInstalled = true;
let mockBad: string | null = null;
let mockSkipped: string | null = null;
const mockBatch = jest.fn(async ({ input }: { input: string[] }) => {
  if (mockBad && input.includes(mockBad)) throw new Error('no');
  return { translatedTexts: input.map((t) => (t === mockSkipped ? '' : `EN:${t}`)) };
});
jest.mock('expo-translate-text', () => ({ onTranslateTask: (p: any) => mockBatch(p) }));
jest.mock('../../src/lookup/translate', () => ({
  translate: async (t: string) => (t === mockBad ? { ok: false, reason: 'error' } : { ok: true, text: `EN:${t}` }),
  translationInstalled: async () => mockInstalled,
  cantoneseCode: async () => { if (mockBad === 'crash') throw new Error('boom'); return 'yue'; },
}));

import BackTranslate from '../../src/app/dev/backtranslate';
import { courseLines } from '../../src/content/checks';

const files: Map<string, string> = jest.requireMock('expo-file-system').__files;
const saved = (lang: string) => JSON.parse(files.get(`file:///doc/backtranslate-${lang}.json`)!);
const open = (lang: string) => renderRouter({ 'dev/backtranslate': BackTranslate }, { initialUrl: `/dev/backtranslate?lang=${lang}` });
const texts = [...new Set(courseLines('mandarin').map((l) => l.text))];
beforeEach(() => { files.clear(); mockBatch.mockClear(); [mockInstalled, mockBad, mockSkipped] = [true, null, null]; });

test('opened, it translates every different line, many at once, and saves them; one left out is asked again', async () => {
  mockSkipped = texts[5];
  const view = await open('mandarin');
  await view.findByText(/^Done/, {}, { timeout: 20000 });
  expect(saved('mandarin').apple).toEqual(Object.fromEntries(texts.map((t) => [t, `EN:${t}`])));
  expect(mockBatch).toHaveBeenCalledTimes(Math.ceil(texts.length / 50));
});

test('a line the translator can’t do is left out; the lines sent with it are kept', async () => {
  mockBad = texts[5];
  const view = await open('mandarin');
  await view.findByText(/^Done/, {}, { timeout: 20000 });
  expect(Object.keys(saved('mandarin').apple)).toEqual(texts.filter((t) => t !== mockBad));
});

test('not downloaded, or a crash: the saved file says so', async () => {
  mockInstalled = false;
  await (await open('mandarin')).findByText(/^Download zh-Hans first/);
  expect(saved('mandarin')).toEqual({ status: expect.stringMatching(/^Download/), apple: {} });
  mockBad = 'crash';
  await (await open('cantonese')).findByText('Couldn’t finish: boom');
  expect(saved('cantonese').status).toBe('Couldn’t finish: boom');
});
