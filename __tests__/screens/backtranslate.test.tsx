jest.setTimeout(30000);
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

jest.mock('expo-file-system', () => {
  const files = new Map<string, string>();
  class File {
    uri: string;
    constructor(...parts: any[]) { this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/'); }
    get exists() { return files.has(this.uri); }
    write(c: string) { files.set(this.uri, c); }
  }
  return { File, Paths: { document: { uri: 'file:///doc' } }, __files: files };
});
let mockTranslate: (text: string, from: string, to: string) => Promise<any> = async (t) => ({ ok: true, text: `EN:${t}` });
jest.mock('../../src/lookup/translate', () => ({
  translate: (t: string, f: string, to: string) => mockTranslate(t, f, to),
  cantoneseCode: async () => null,
}));

import BackTranslate from '../../src/app/dev/backtranslate';
import { courseLines } from '../../src/content/checks';

const fs = jest.requireMock('expo-file-system');
const routes = { 'dev/backtranslate': BackTranslate };
beforeEach(() => { fs.__files.clear(); mockTranslate = async (t) => ({ ok: true, text: `EN:${t}` }); });

test('translates every course line back to English and saves the results', async () => {
  const view = await renderRouter(routes, { initialUrl: '/dev/backtranslate?lang=mandarin' });
  await fireEvent.press(await view.findByText('Start'));
  await view.findByText(/^Done/, {}, { timeout: 20000 });
  const saved = JSON.parse(fs.__files.get('file:///doc/backtranslate-mandarin.json'));
  const first = courseLines('mandarin')[0];
  expect(saved[first.id]).toEqual({ text: first.text, apple: `EN:${first.text}` });
  expect(Object.keys(saved)).toHaveLength(courseLines('mandarin').length);
});

test('translator not downloaded: says so and saves nothing', async () => {
  mockTranslate = async () => ({ ok: false, reason: 'needs-download' });
  const view = await renderRouter(routes, { initialUrl: '/dev/backtranslate?lang=cantonese' });
  await fireEvent.press(await view.findByText('Start'));
  expect(await view.findByText(/download the language first/)).toBeTruthy();
  expect(fs.__files.size).toBe(0);
});

test('a line the translator fails on is skipped; the rest are still saved, sorted by id', async () => {
  const bad = courseLines('mandarin')[5];
  mockTranslate = async (t) => (t === bad.text ? { ok: false, reason: 'error' } : { ok: true, text: `EN:${t}` });
  const view = await renderRouter(routes, { initialUrl: '/dev/backtranslate?lang=mandarin' });
  await fireEvent.press(await view.findByText('Start'));
  expect(await view.findByText(/^Done.*failed/, {}, { timeout: 20000 })).toBeTruthy();
  const raw = fs.__files.get('file:///doc/backtranslate-mandarin.json');
  const saved = JSON.parse(raw);
  expect(saved[bad.id]).toBeUndefined();
  expect(Object.keys(saved)).toEqual(Object.keys(saved).sort());
  expect(raw).toContain('\n');
});

test('if the translator crashes, the screen says so and Start works again', async () => {
  let calls = 0;
  mockTranslate = async () => { calls++; throw new Error('boom'); };
  const view = await renderRouter(routes, { initialUrl: '/dev/backtranslate?lang=mandarin' });
  await fireEvent.press(await view.findByText('Start'));
  expect(await view.findByText(/Couldn’t finish: boom/)).toBeTruthy();
  await fireEvent.press(view.getByText('Start'));
  expect(calls).toBe(2); // Start wasn't left disabled
});

test('a one-off error on the first line is skipped, not reported as "download the translator"', async () => {
  const first = courseLines('mandarin')[0];
  mockTranslate = async (t) => (t === first.text ? { ok: false, reason: 'error' } : { ok: true, text: `EN:${t}` });
  const view = await renderRouter(routes, { initialUrl: '/dev/backtranslate?lang=mandarin' });
  await fireEvent.press(await view.findByText('Start'));
  expect(await view.findByText(/^Done.*1 failed/, {}, { timeout: 20000 })).toBeTruthy();
  expect(view.queryByText(/Download the translator/)).toBeNull();
});
