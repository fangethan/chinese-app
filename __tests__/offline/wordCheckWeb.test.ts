import { downloadWordCheck, wordCheckOffline } from '../../src/offline/wordCheck.web';
import { MODEL_FILES } from '../../src/speech/wordCheckModel';

const saved = new Map<string, unknown>();
const fetched: string[] = [];
const looked: string[] = [];
let failAt = '';
beforeAll(() => {
  // The test setup swaps in its own streams, which don't mix with Node's Response.
  globalThis.TransformStream = jest.requireActual('node:stream/web').TransformStream;
  (globalThis as any).caches = { open: async () => ({
    match: async (u: string) => { looked.push(u); return saved.get(u); },
    put: async (u: string, r: Response) => { await r.arrayBuffer(); saved.set(u, r); },
  }) };
  globalThis.fetch = (async (u: string) => {
    fetched.push(u);
    return u.endsWith(failAt) && failAt ? new Response(null, { status: 503 }) : new Response(new Uint8Array(10));
  }) as unknown as typeof fetch;
});

test('a download that stops is not "ready", and trying again fetches only what is missing', async () => {
  failAt = MODEL_FILES[4];
  await expect(downloadWordCheck(() => {})).rejects.toThrow('503');
  expect(await wordCheckOffline()).toBe(false);

  failAt = '';
  fetched.length = 0;
  const progress: number[] = [];
  await downloadWordCheck((p) => progress.push(p));
  expect(await wordCheckOffline()).toBe(true);
  expect(fetched.map((u) => u.split('/').pop())).toEqual(MODEL_FILES.slice(4));
  expect(Math.max(...progress)).toBeLessThan(100); // only finishing says it's done
});

test('whether it is saved is told from the last file alone: Safari reads all of every file it looks up', async () => {
  await downloadWordCheck(() => {});
  looked.length = 0;
  expect(await wordCheckOffline()).toBe(true);
  expect(looked.map((u) => u.split('/').pop())).toEqual(MODEL_FILES.slice(-1));
});
