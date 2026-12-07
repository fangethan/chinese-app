import * as http from 'http';
import type { AddressInfo } from 'net';
import { nodeFetch } from '../helpers/nodeFetch';

let server: http.Server;
let base: string;
const seen: { method?: string; headers: http.IncomingHttpHeaders; body: Buffer }[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      seen.push({ method: req.method, headers: req.headers, body: Buffer.concat(chunks) });
      const code = req.url?.includes('bad') ? 400 : 200;
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ RecognitionStatus: 'Success', DisplayText: '你好' }));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

test('jest-expo global fetch is a stub (why nodeFetch exists)', async () => {
  const before = seen.length;
  const res: any = await fetch(`${base}/x`).catch(() => undefined);
  expect(res?.status).toBeUndefined();
  expect(seen.length).toBe(before); // no request ever reached the server
});

test('nodeFetch makes a real request: method, headers, body, status, json', async () => {
  const res = await nodeFetch(`${base}/ok`, { method: 'POST', headers: { 'X-Test': '1' }, body: new Uint8Array([1, 2]) });
  expect(res.ok).toBe(true);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ RecognitionStatus: 'Success', DisplayText: '你好' });
  expect(seen.at(-1)).toMatchObject({ method: 'POST', headers: expect.objectContaining({ 'x-test': '1' }) });
  expect([...seen.at(-1)!.body]).toEqual([1, 2]);
});

test('nodeFetch reports non-2xx without throwing', async () => {
  const res = await nodeFetch(`${base}/bad`, { method: 'POST' });
  expect(res.ok).toBe(false);
  expect(res.status).toBe(400);
});
