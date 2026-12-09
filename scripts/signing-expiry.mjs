// When free Apple ID signing for this app runs out: the newest Xcode provisioning profile for its bundle id.
// (The install date is only a guess: a reinstall can reuse a profile made days earlier.)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** entries: [{ appId: 'TEAMID.bundle.id', expires: ISO }] → the latest expiry for this bundle id, or null. */
export function pickExpiry(entries, bundleId) {
  const mine = entries.filter((e) => e.appId.replace(/^[^.]+\./, '') === bundleId).map((e) => e.expires).sort();
  return mine.at(-1) ?? null;
}

const DIRS = ['Library/Developer/Xcode/UserData/Provisioning Profiles', 'Library/MobileDevice/Provisioning Profiles'];

/** Reads the Mac's cached profiles (team ids never leave this function). */
export function signingExpiry(bundleId) {
  const entries = [];
  for (const d of DIRS.map((p) => path.join(os.homedir(), p))) {
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).filter((n) => n.endsWith('.mobileprovision'))) {
      try {
        const xml = execFileSync('security', ['cms', '-D', '-i', path.join(d, f)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
        const get = (key) => execFileSync('plutil', ['-extract', key, 'raw', '-'], { input: xml, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
        entries.push({ appId: get('Entitlements.application-identifier'), expires: new Date(get('ExpirationDate')).toISOString() });
      } catch { /* not readable: skip */ }
    }
  }
  return pickExpiry(entries, bundleId);
}
