#!/usr/bin/env node
/**
 * Sheng's update server: the installed app asks it for new code each time it opens (design §7n).
 * Listens on this Mac's Tailscale address only, so nothing outside your own devices can reach it.
 *   npm run updates:serve
 */
const http = require('http');
const path = require('path');
const { execFileSync } = require('child_process');
const { manifestResponse, assetResponse } = require('./manifest');

const ROOT = process.env.UPDATES_DIR || path.resolve(__dirname, '../../updates');
const PORT = Number(process.env.PORT || 3100);

function tailscale(args) {
  for (const bin of ['tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale']) {
    try { return execFileSync(bin, args, { encoding: 'utf8' }); } catch { /* next */ }
  }
  return null;
}
const tailscaleIp = () => tailscale(['ip', '-4'])?.trim().split('\n')[0] || null;
/** This Mac's Tailscale name: asset links use it, because iOS blocks plain http to a bare IP. */
function tailscaleName() {
  try { return JSON.parse(tailscale(['status', '--json']) ?? '{}').Self?.DNSName?.replace(/\.$/, '') || null; } catch { return null; }
}

const HOST = process.env.HOST || tailscaleIp();
const NAME = process.env.PUBLIC_HOST || tailscaleName() || HOST;
if (!HOST) {
  console.error('Tailscale is not connected on this Mac. Turn it on, or set HOST.');
  process.exit(1);
}
const BASE = `http://${NAME}:${PORT}`;

http.createServer((req, res) => {
  const url = new URL(req.url, BASE);
  let out;
  if (req.method !== 'GET') out = { status: 405, headers: {}, body: Buffer.from('Method not allowed') };
  else if (url.pathname === '/api/manifest') out = manifestResponse(req.headers, ROOT, BASE);
  else if (url.pathname === '/assets') out = assetResponse(ROOT, url.searchParams.get('path'));
  else out = { status: 404, headers: {}, body: Buffer.from('Not found') };
  console.log(new Date().toISOString(), req.method, url.pathname, url.searchParams.get('path') ?? '', out.status);
  res.writeHead(out.status, out.headers);
  res.end(out.body);
}).listen(PORT, HOST, () => console.log(`Sheng updates at ${BASE}/api/manifest (from ${ROOT})`));
