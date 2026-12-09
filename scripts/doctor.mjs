#!/usr/bin/env node
/**
 * Health check for everything Sheng's delivery depends on.  npm run doctor
 * Prints one line per check; exits 1 if anything needed for updates is broken.
 * Never prints this Mac's Tailscale name or IP (keep logs shareable).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let failed = false;
const ok = (msg) => console.log(`✓ ${msg}`);
const warn = (msg) => console.log(`! ${msg}`);
const bad = (msg) => { failed = true; console.log(`✗ ${msg}`); };
const run = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };

// Node
const want = fs.readFileSync(path.join(root, '.nvmrc'), 'utf8').trim();
const major = process.versions.node.split('.')[0];
if (major === want) ok(`Node ${process.versions.node}`); else bad(`Node ${process.versions.node}, but the project uses ${want} (run: nvm use)`);

// Tailscale
let status = null;
for (const bin of ['tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale']) {
  const out = run(bin, ['status', '--json']);
  if (out) { try { status = JSON.parse(out); } catch { /* next */ } break; }
}
const name = status?.Self?.DNSName?.replace(/\.$/, '');
if (!status) bad('Tailscale not found or not running on this Mac');
else if (status.BackendState !== 'Running') bad(`Tailscale is ${status.BackendState}: turn it on`);
else if (!name) bad('Tailscale has no MagicDNS name for this Mac: turn MagicDNS on in the Tailscale admin');
else ok('Tailscale is on, with a MagicDNS name');
const phones = Object.values(status?.Peer ?? {}).filter((p) => /ios/i.test(p.OS ?? ''));
if (status && phones.length === 0) warn('No iPhone on your Tailscale network');
else if (phones.length) ok(`iPhone on Tailscale: ${phones.some((p) => p.Online) ? 'online' : 'offline right now'}`);

// Signing key
const dir = process.env.SHENG_DIR || path.join(os.homedir(), '.sheng-updates');
const key = path.join(dir, 'keys/private-key.pem');
if (!fs.existsSync(key)) bad('No update-signing key yet (run npm run install:phone once)');
else if ((fs.statSync(key).mode & 0o077) !== 0) bad(`Signing key is readable by others: chmod 600 ${key}`);
else ok('Update-signing key present and private');

// Update server
if (name) {
  try {
    const res = await fetch(`http://${name}:3100/health`, { signal: AbortSignal.timeout(4000) });
    const h = await res.json();
    ok(`Update server is up (${h.updates} published update${h.updates === 1 ? '' : 's'})`);
  } catch {
    bad('Update server not reachable (start it: npm run updates:service -- install)');
  }
}
const plist = path.join(os.homedir(), 'Library/LaunchAgents/com.sheng.updates.plist');
if (fs.existsSync(plist)) ok('Update server runs as a background service'); else warn('Update server is not a background service (npm run updates:service -- install)');

// Phone build vs current native parts
const installed = path.join(root, 'updates/.installed-runtime');
if (fs.existsSync(installed)) {
  const days = Math.floor((Date.now() - fs.statSync(installed).mtimeMs) / 86400000);
  if (days >= 7) bad(`Phone app installed ${days} days ago: free signing has expired, reinstall (npm run install:phone)`);
  else if (days >= 5) warn(`Phone app installed ${days} days ago: free signing expires at 7, reinstall soon`);
  else ok(`Phone app installed ${days} day${days === 1 ? '' : 's'} ago`);
  // Worked out exactly as install-phone.sh does (the update address and certificate are part of the app config).
  const env = { ...process.env, SHENG_UPDATE_URL: `http://${name}:3100/api/manifest`, SHENG_UPDATE_CERT: path.join(dir, 'certs/certificate.pem') };
  let out = null;
  try { out = execFileSync('npx', ['expo-updates', 'runtimeversion:resolve', '--platform', 'ios'], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* reported below */ }
  try {
    const current = JSON.parse(out ?? '').runtimeVersion;
    if (current === fs.readFileSync(installed, 'utf8').trim()) ok('Phone build matches the current native parts (updates will reach it)');
    else warn('Native parts changed since the phone was installed: updates won’t reach it until npm run install:phone');
  } catch { warn('Couldn’t work out the current runtime version'); }
} else {
  warn('No phone install recorded yet (npm run install:phone)');
}

// CocoaPods
const pods = run('pod', ['--version'])?.trim();
if (!pods) warn('CocoaPods not found (needed to build: brew install cocoapods)');
else if (Number(pods.split('.')[1]) < 13 && pods.startsWith('1.')) bad(`CocoaPods ${pods} is too old (need 1.13+: brew install cocoapods)`);
else ok(`CocoaPods ${pods}`);

process.exit(failed ? 1 : 0);
