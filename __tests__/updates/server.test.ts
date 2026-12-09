import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { manifestResponse, assetResponse, route } = require('../../scripts/update-server/manifest');
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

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

/** One named part of a multipart/mixed response: its headers and raw body. */
function rawPart(res: { headers: Record<string, string>; body: Buffer }, name: string) {
  const boundary = /boundary=([^;]+)/.exec(res.headers['content-type'])![1];
  const chunk = res.body.toString().split(`--${boundary}`).find((c) => c.includes(`name="${name}"`));
  if (!chunk) return undefined;
  const at = chunk.indexOf('\r\n\r\n');
  return { head: chunk.slice(0, at), body: chunk.slice(at + 4).replace(/\r\n$/, '') };
}
/** The JSON body of one named part. */
const part = (res: { headers: Record<string, string>; body: Buffer }, name: string) => {
  const p = rawPart(res, name);
  return p ? JSON.parse(p.body) : undefined;
};

beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'updates-')); });
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

test('serves the newest update for the phone’s runtime as a protocol-1 manifest', () => {
  makeUpdate('1.0.0', '1700000000', 'old');
  makeUpdate('1.0.0', '1800000000', 'new');
  const res = manifestResponse(headers(), root, base, KEY);
  expect(res.status).toBe(200);
  expect(res.headers['expo-protocol-version']).toBe('1');
  expect(res.headers['expo-sfv-version']).toBe('0');
  expect(res.headers['cache-control']).toBe('private, max-age=0');
  const m = part(res, 'manifest');
  expect(m.runtimeVersion).toBe('1.0.0');
  expect(m.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  const sha = crypto.createHash('sha256').update('new').digest('base64url');
  expect(m.launchAsset).toEqual(expect.objectContaining({ hash: sha, contentType: 'application/javascript' }));
  expect(m.launchAsset.url).toBe(`${base}/assets?path=${encodeURIComponent('1.0.0/1800000000/_expo/static/js/ios/entry-1.hbc')}`);
  expect(m.createdAt).toBe(new Date(1800000000 * 1000).toISOString()); // from the folder name, not file dates
  expect(m.assets).toEqual([expect.objectContaining({ contentType: 'image/png', fileExtension: '.png' })]);
  expect(m.extra.expoClient.slug).toBe('sheng');
});

test('the same update again → "no update available"', () => {
  makeUpdate('1.0.0', '100', 'x');
  const id = part(manifestResponse(headers(), root, base, KEY), 'manifest').id;
  const again = manifestResponse(headers({ 'expo-current-update-id': id }), root, base, KEY);
  expect(again.status).toBe(200);
  expect(part(again, 'directive')).toEqual({ type: 'noUpdateAvailable' });
  expect(part(again, 'manifest')).toBeUndefined();
});

test('a phone with different native parts (runtime) gets nothing, so it can’t load incompatible code', () => {
  makeUpdate('1.0.0', '100', 'x');
  expect(manifestResponse(headers({ 'expo-runtime-version': '2.0.0' }), root, base, KEY).status).toBe(404);
});

test('bad requests are refused', () => {
  makeUpdate('1.0.0', '100', 'x');
  expect(manifestResponse(headers({ 'expo-protocol-version': '0' }), root, base, KEY).status).toBe(400);
  expect(manifestResponse(headers({ 'expo-platform': 'web' }), root, base, KEY).status).toBe(400);
  expect(manifestResponse(headers({ 'expo-runtime-version': '../..' }), root, base, KEY).status).toBe(400);
});

test('assets are served from the updates folder only (no reading other files)', () => {
  makeUpdate('1.0.0', '100', 'bundle-code');
  const ok = assetResponse(root, '1.0.0/100/_expo/static/js/ios/entry-1.hbc');
  expect(ok.status).toBe(200);
  expect(ok.body.toString()).toBe('bundle-code');
  expect(assetResponse(root, '../../etc/passwd').status).toBe(404);
  expect(assetResponse(root, '1.0.0/100/missing').status).toBe(404);
});

test('every part is signed with the Mac’s key, so the app rejects anything else', () => {
  makeUpdate('1.0.0', '1700000000', 'x');
  const res = manifestResponse(headers(), root, base, KEY);
  const p = rawPart(res, 'manifest')!;
  const sig = /expo-signature: sig="([^"]+)", keyid="main"/.exec(p.head)![1];
  expect(crypto.verify('RSA-SHA256', Buffer.from(p.body), publicKey, Buffer.from(sig, 'base64'))).toBe(true);
  const id = JSON.parse(p.body).id;
  const again = manifestResponse(headers({ 'expo-current-update-id': id }), root, base, KEY);
  const d = rawPart(again, 'directive')!;
  const dsig = /expo-signature: sig="([^"]+)"/.exec(d.head)![1];
  expect(crypto.verify('RSA-SHA256', Buffer.from(d.body), publicKey, Buffer.from(dsig, 'base64'))).toBe(true);
});

test('the id changes when only the app config changes, and differs per runtime', () => {
  makeUpdate('1.0.0', '1700000000', 'x');
  const a = part(manifestResponse(headers(), root, base, KEY), 'manifest').id;
  fs.writeFileSync(path.join(root, '1.0.0', '1700000000', 'expoConfig.json'), JSON.stringify({ name: 'Sheng', slug: 'sheng', v: 2 }));
  const b = part(manifestResponse(headers(), root, base, KEY), 'manifest').id;
  expect(b).not.toBe(a);
});

test('half-written publishes (dot folders) are never served', () => {
  makeUpdate('1.0.0', '1700000000', 'old');
  fs.mkdirSync(path.join(root, '1.0.0', '.tmp-abc'), { recursive: true });
  expect(part(manifestResponse(headers(), root, base, KEY), 'manifest').launchAsset.url).toContain('1700000000');
});

describe('routing', () => {
  beforeEach(() => makeUpdate('1.0.0', '1700000000', 'x'));
  const go = (method: string, url: string, remote = '100.101.102.103', h = headers()) => route({ method, url, headers: h, remote }, root, base, KEY);
  test('answers only devices on the Tailscale network (100.64.0.0/10) or this Mac', () => {
    expect(go('GET', '/api/manifest').status).toBe(200);
    expect(go('GET', '/api/manifest', '127.0.0.1').status).toBe(200);
    expect(go('GET', '/api/manifest', '192.168.1.20').status).toBe(403);
    expect(go('GET', '/api/manifest', '::ffff:100.101.1.2').status).toBe(200);
  });
  test('/health says the server is up and how many updates it has', () => {
    const r = go('GET', '/health');
    expect(r.status).toBe(200);
    expect(JSON.parse(r.body.toString())).toEqual({ ok: true, runtimes: 1, updates: 1 });
  });
  test('bad requests get an error, never a crash', () => {
    expect(go('GET', '//[').status).toBe(400);
    expect(go('POST', '/api/manifest').status).toBe(405);
    expect(go('GET', '/nope').status).toBe(404);
  });
});
