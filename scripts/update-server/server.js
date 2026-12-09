#!/usr/bin/env node
/**
 * Sheng's update server: the installed app asks it for new code each time it opens (design §7n).
 * Listens on this Mac's Tailscale address and answers only Tailscale devices; every reply is signed.
 *   npm run updates:serve
 */
const fs = require('fs');
const os = require('os');
const http = require('http');
const path = require('path');
const { execFileSync } = require('child_process');
const { route } = require('./manifest');

const ROOT = process.env.SHENG_UPDATES_DIR || path.resolve(__dirname, '../../updates');
const PORT = Number(process.env.SHENG_UPDATES_PORT || 3100);
const KEY_PATH = process.env.SHENG_UPDATE_KEY || path.join(os.homedir(), '.sheng-updates/keys/private-key.pem');

function tailscale(args) {
  for (const bin of ['tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale']) {
    try { return execFileSync(bin, args, { encoding: 'utf8' }); } catch { /* next */ }
  }
  return null;
}
/** This Mac's Tailscale IPv4, or null (the CLI can print other text when it can't answer, e.g. under launchd). */
const tailscaleIp = () => {
  const ip = tailscale(['ip', '-4'])?.trim().split('\n')[0] ?? '';
  return /^100\.\d+\.\d+\.\d+$/.test(ip) ? ip : null;
};
/** This Mac's Tailscale name: asset links use it, because iOS blocks plain http to a bare IP. */
function tailscaleName() {
  try {
    const n = JSON.parse(tailscale(['status', '--json']) ?? '{}').Self?.DNSName?.replace(/\.$/, '');
    return n && /\.ts\.net$/.test(n) ? n : null;
  } catch { return null; }
}

if (!fs.existsSync(KEY_PATH)) {
  console.error(`No signing key at ${KEY_PATH}. Run npm run install:phone (or npm run updates:publish) once to create it.`);
  process.exit(1);
}
const KEY = fs.readFileSync(KEY_PATH, 'utf8');
const IP = process.env.SHENG_UPDATES_HOST || tailscaleIp();
if (!IP) {
  console.error('Tailscale is not connected on this Mac. Turn it on, or set SHENG_UPDATES_HOST.');
  process.exit(1);
}
const BASE = `http://${process.env.SHENG_UPDATES_PUBLIC_HOST || tailscaleName() || IP}:${PORT}`;

http.createServer((req, res) => {
  const out = route({ method: req.method, url: req.url, headers: req.headers, remote: req.socket.remoteAddress }, ROOT, BASE, KEY);
  const p = (() => { try { return new URL(req.url, BASE); } catch { return null; } })();
  console.log(new Date().toISOString(), req.method, p?.pathname ?? '?', p?.searchParams.get('path') ?? '', out.status);
  res.writeHead(out.status, out.headers);
  res.end(out.body);
}).listen(PORT, IP, () => console.log(`Sheng updates (signed) at ${BASE}/api/manifest (from ${ROOT})`));
