import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { manifestResponse, assetResponse } = require('../../scripts/update-server/manifest');

let root: string;
const base = 'http://100.64.0.1:3100';
const headers = (over: Record<string, string> = {}) => ({
  'expo-protocol-version': '1', 'expo-platform': 'ios', 'expo-runtime-version': '1.0.0', accept: 'multipart/mixed', ...over,
});

function makeUpdate(runtime: string, name: string, bundle: string) {
  const dir = path.join(root, runtime, name);
  fs.mkdirSync(path.join(dir, '_expo/static/js/ios'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dir, '_expo/static/js/ios/entry-1.hbc'), bundle);
  fs.writeFileSync(path.join(dir, 'assets/abc123'), 'png-bytes');
  fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({
    version: 0, bundler: 'metro',
    fileMetadata: { ios: { bundle: '_expo/static/js/ios/entry-1.hbc', assets: [{ path: 'assets/abc123', ext: 'png' }] } },
  }));
  fs.writeFileSync(path.join(dir, 'expoConfig.json'), JSON.stringify({ name: 'Sheng', slug: 'sheng' }));
}

/** The JSON body of one named part of a multipart/mixed response. */
function part(res: { headers: Record<string, string>; body: Buffer }, name: string) {
  const boundary = /boundary=([^;]+)/.exec(res.headers['content-type'])![1];
  const chunk = res.body.toString().split(`--${boundary}`).find((c) => c.includes(`name="${name}"`));
  return chunk ? JSON.parse(chunk.slice(chunk.indexOf('\r\n\r\n') + 4).trim()) : undefined;
}

beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'updates-')); });
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

test('serves the newest update for the phone’s runtime as a protocol-1 manifest', () => {
  makeUpdate('1.0.0', '100', 'old');
  makeUpdate('1.0.0', '200', 'new');
  const res = manifestResponse(headers(), root, base);
  expect(res.status).toBe(200);
  expect(res.headers['expo-protocol-version']).toBe('1');
  expect(res.headers['expo-sfv-version']).toBe('0');
  expect(res.headers['cache-control']).toBe('private, max-age=0');
  const m = part(res, 'manifest');
  expect(m.runtimeVersion).toBe('1.0.0');
  expect(m.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  const sha = crypto.createHash('sha256').update('new').digest('base64url');
  expect(m.launchAsset).toEqual(expect.objectContaining({ hash: sha, contentType: 'application/javascript' }));
  expect(m.launchAsset.url).toBe(`${base}/assets?path=${encodeURIComponent('1.0.0/200/_expo/static/js/ios/entry-1.hbc')}`);
  expect(m.assets).toEqual([expect.objectContaining({ contentType: 'image/png', fileExtension: '.png' })]);
  expect(m.extra.expoClient.slug).toBe('sheng');
});

test('the same update again → "no update available"', () => {
  makeUpdate('1.0.0', '100', 'x');
  const id = part(manifestResponse(headers(), root, base), 'manifest').id;
  const again = manifestResponse(headers({ 'expo-current-update-id': id }), root, base);
  expect(again.status).toBe(200);
  expect(part(again, 'directive')).toEqual({ type: 'noUpdateAvailable' });
  expect(part(again, 'manifest')).toBeUndefined();
});

test('a phone with different native parts (runtime) gets nothing, so it can’t load incompatible code', () => {
  makeUpdate('1.0.0', '100', 'x');
  expect(manifestResponse(headers({ 'expo-runtime-version': '2.0.0' }), root, base).status).toBe(404);
});

test('bad requests are refused', () => {
  makeUpdate('1.0.0', '100', 'x');
  expect(manifestResponse(headers({ 'expo-protocol-version': '0' }), root, base).status).toBe(400);
  expect(manifestResponse(headers({ 'expo-platform': 'web' }), root, base).status).toBe(400);
  expect(manifestResponse(headers({ 'expo-runtime-version': '../..' }), root, base).status).toBe(400);
});

test('assets are served from the updates folder only (no reading other files)', () => {
  makeUpdate('1.0.0', '100', 'bundle-code');
  const ok = assetResponse(root, '1.0.0/100/_expo/static/js/ios/entry-1.hbc');
  expect(ok.status).toBe(200);
  expect(ok.body.toString()).toBe('bundle-code');
  expect(assetResponse(root, '../../etc/passwd').status).toBe(404);
  expect(assetResponse(root, '1.0.0/100/missing').status).toBe(404);
});
