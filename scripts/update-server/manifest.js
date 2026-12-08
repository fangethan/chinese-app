/**
 * Self-hosted expo-updates server logic (protocol 1), for Sheng over Tailscale.
 * Updates live in <root>/<runtimeVersion>/<numeric id>/ as written by `npx expo export`
 * (metadata.json, bundle, assets) plus expoConfig.json. No external dependencies.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ttf: 'font/ttf', otf: 'font/otf', json: 'application/json', mp3: 'audio/mpeg', wav: 'audio/wav' };
const SAFE = /^[A-Za-z0-9._()-]+$/;

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('base64url');
const md5 = (buf) => crypto.createHash('md5').update(buf).digest('hex');
const uuidFrom = (hex) => `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;

function latestUpdateDir(root, runtime) {
  const dir = path.join(root, runtime);
  if (!fs.existsSync(dir)) return null;
  const names = fs.readdirSync(dir).filter((n) => /^\d+$/.test(n)).sort((a, b) => Number(b) - Number(a));
  return names.length ? path.join(dir, names[0]) : null;
}

function assetUrl(base, root, file) {
  return `${base}/assets?path=${encodeURIComponent(path.relative(root, file).split(path.sep).join('/'))}`;
}

function asset(base, root, file, contentType, ext) {
  const buf = fs.readFileSync(file);
  return { hash: sha256(buf), key: md5(buf), contentType, ...(ext ? { fileExtension: `.${ext}` } : {}), url: assetUrl(base, root, file) };
}

function buildManifest(root, dir, runtime, platform, base) {
  const metaRaw = fs.readFileSync(path.join(dir, 'metadata.json'));
  const meta = JSON.parse(metaRaw.toString()).fileMetadata[platform];
  const configPath = path.join(dir, 'expoConfig.json');
  const expoClient = fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, 'utf8')) : {};
  return {
    id: uuidFrom(crypto.createHash('sha256').update(metaRaw).digest('hex')),
    createdAt: fs.statSync(path.join(dir, 'metadata.json')).mtime.toISOString(),
    runtimeVersion: runtime,
    launchAsset: { ...asset(base, root, path.join(dir, meta.bundle), 'application/javascript'), fileExtension: '.bundle' },
    assets: meta.assets.map((a) => asset(base, root, path.join(dir, a.path), MIME[a.ext] || 'application/octet-stream', a.ext)),
    metadata: {},
    extra: { expoClient },
  };
}

function multipart(parts) {
  const boundary = `sheng-${crypto.randomBytes(8).toString('hex')}`;
  const body = parts.map(({ name, json }) =>
    `--${boundary}\r\ncontent-disposition: form-data; name="${name}"\r\ncontent-type: application/json; charset=utf-8\r\n\r\n${JSON.stringify(json)}\r\n`,
  ).join('') + `--${boundary}--\r\n`;
  return { boundary, body: Buffer.from(body) };
}

const error = (status, message) => ({ status, headers: { 'content-type': 'text/plain' }, body: Buffer.from(message) });

/** Response to GET /api/manifest. `headers` are the request headers (lower-case names). */
function manifestResponse(headers, root, base) {
  if (headers['expo-protocol-version'] !== '1') return error(400, 'Unsupported protocol version');
  const platform = headers['expo-platform'];
  if (platform !== 'ios' && platform !== 'android') return error(400, 'Unsupported platform');
  const runtime = headers['expo-runtime-version'];
  if (!runtime || !SAFE.test(runtime) || runtime.startsWith('.')) return error(400, 'Bad runtime version');
  const dir = latestUpdateDir(root, runtime);
  if (!dir) return error(404, 'No update for this runtime version');
  let manifest;
  try { manifest = buildManifest(root, dir, runtime, platform, base); } catch (e) { return error(404, `Update unreadable: ${e.message}`); }
  const parts = headers['expo-current-update-id'] === manifest.id
    ? [{ name: 'directive', json: { type: 'noUpdateAvailable' } }]
    : [{ name: 'manifest', json: manifest }, { name: 'extensions', json: { assetRequestHeaders: {} } }];
  const { boundary, body } = multipart(parts);
  return {
    status: 200,
    headers: {
      'expo-protocol-version': '1',
      'expo-sfv-version': '0',
      'cache-control': 'private, max-age=0',
      'content-type': `multipart/mixed; boundary=${boundary}`,
    },
    body,
  };
}

/** Response to GET /assets?path=…; only files inside `root`. */
function assetResponse(root, relPath) {
  const resolved = path.resolve(root, relPath || '');
  if (!resolved.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    return error(404, 'Not found');
  }
  const ext = path.extname(resolved).slice(1);
  const type = /\.(hbc|bundle|js)$/.test(resolved) ? 'application/javascript' : MIME[ext] || 'application/octet-stream';
  return { status: 200, headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' }, body: fs.readFileSync(resolved) };
}

module.exports = { manifestResponse, assetResponse };
