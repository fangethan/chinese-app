// Builds the web version into dist/ (npm run web:build), ready for GitHub Pages (.github/workflows/web.yml).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_PARTS, MODEL } from '../src/speech/wordCheckModel.ts';

const BASE = '/chinese-app'; // the same folder as in public/index.html
const DIST = 'dist';
const CACHE = 'node_modules/.cache/sensevoice';
const NAME = 'sherpa-onnx-wasm-2.0.4-vad-asr-sense-voice-int8-silero-vad';
const RELEASE = `https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.4/${NAME}.tar.bz2`;
const SHA256 = '839728551f3f3abbe05fba8e8e47e17756648298c9ac5fb59cf0f1e740ebd37b';

execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', DIST, '--clear'], {
  stdio: 'inherit', env: { ...process.env, WEB_BASE_URL: BASE, EXPO_PUBLIC_BUILT_AT: new Date().toISOString() },
});
fs.copyFileSync('assets/icon.png', `${DIST}/icon.png`);
fs.copyFileSync(`${DIST}/index.html`, `${DIST}/404.html`); // GitHub Pages shows it for a screen's own address

// Everything the app needs offline, except the speech model (downloaded from Settings when the person asks).
const files = fs.readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => path.relative(DIST, path.join(f.parentPath, f.name)))
  .filter((f) => !['sw.js', '404.html', 'index.html', 'metadata.json'].includes(f))
  .sort();
const version = createHash('sha256');
for (const f of ['index.html', ...files]) version.update(f).update(fs.readFileSync(`${DIST}/${f}`));
const list = ['./', ...files];
const sw = fs.readFileSync(`${DIST}/sw.js`, 'utf8');
const filled = sw
  .replace("const VERSION = 'dev';", `const VERSION = '${version.digest('hex').slice(0, 12)}';`)
  .replace('const FILES = [];', `const FILES = ${JSON.stringify(list)};`);
if (filled.includes("'dev'") || filled.includes('FILES = [];')) throw new Error('public/sw.js: placeholders not found');
fs.writeFileSync(`${DIST}/sw.js`, filled);

// The speech model, from sherpa-onnx's official release.
fs.mkdirSync(CACHE, { recursive: true });
const tar = `${CACHE}/${NAME}.tar.bz2`;
if (!fs.existsSync(tar)) execFileSync('curl', ['-fL', '--retry', '3', '-o', tar, RELEASE], { stdio: 'inherit' });
const sha = createHash('sha256').update(fs.readFileSync(tar)).digest('hex');
if (sha !== SHA256) throw new Error(`Speech model: unexpected contents (${sha}). Delete ${tar} and retry.`);
const out = `${DIST}/sensevoice`;
fs.mkdirSync(out, { recursive: true });
execFileSync('tar', ['-xjf', tar, '-C', out, '--strip-components', '2',
  ...[...MODEL.scripts, MODEL.wasm, MODEL.data].map((f) => `./${NAME}/${f}`)]);
const data = fs.readFileSync(`${out}/${MODEL.data}`);
if (data.length !== MODEL.dataSize) throw new Error('Speech model: size differs from src/speech/wordCheckModel.ts');
DATA_PARTS.forEach((name, i) => fs.writeFileSync(`${out}/${name}`, data.subarray(i * MODEL.partSize, (i + 1) * MODEL.partSize)));
fs.rmSync(`${out}/${MODEL.data}`);
console.log(`Web version ready in ${DIST}/ (${files.length} files + speech model)`);
