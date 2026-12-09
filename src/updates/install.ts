import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * When this copy of the app was installed (UX & infrastructure review §2.7): a free Apple ID signs the app
 * for 7 days, so the app warns before it stops opening.
 */
export interface InstallInfo { installedAt: string; embeddedId: string; /** From the provisioning profile, when readable. */ expiresAt?: string }
export interface LaunchState { isEnabled: boolean; isEmbeddedLaunch: boolean; updateId: string | null }

export const SIGNING_DAYS = 7;
const KEY = 'install.info';
const DAY = 86400000;

/** The first launch of a new build (its built-in code) starts the clock; later launches keep it. */
export function noteLaunch(stored: InstallInfo | null, s: LaunchState, now: Date): InstallInfo | null {
  if (!s.isEnabled) return stored;
  if (s.isEmbeddedLaunch && s.updateId && stored?.embeddedId !== s.updateId) {
    return { installedAt: now.toISOString(), embeddedId: s.updateId };
  }
  return stored;
}

/** Days left counted from the install date (0–7; a clock set backwards can't push it past 7). */
export function daysLeft(info: InstallInfo, now: Date): number {
  const used = Math.max(0, Math.floor((now.getTime() - new Date(info.installedAt).getTime()) / DAY));
  return Math.max(0, SIGNING_DAYS - used);
}

/**
 * Days until the app stops opening. The profile's real expiry wins: a reinstall can reuse a profile Xcode made
 * days earlier, so the install date alone would overstate it.
 */
export function signingDaysLeft(info: InstallInfo, now: Date): number {
  if (!info.expiresAt) return daysLeft(info, now);
  const left = Math.floor((new Date(info.expiresAt).getTime() - now.getTime()) / DAY);
  return Math.min(SIGNING_DAYS, Math.max(0, left));
}

/** ExpirationDate from embedded.mobileprovision (a signed wrapper around a text plist), or null. */
export function expiryFromProfile(bytes: Uint8Array): string | null {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const m = /<key>ExpirationDate<\/key>\s*<date>([^<]+)<\/date>/.exec(text);
  return m ? m[1] : null;
}

function readProfileExpiry(): Promise<string | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const f = new File(Paths.bundle, 'embedded.mobileprovision');
    if (!f.exists) return Promise.resolve(null);
    return f.bytes().then(expiryFromProfile).catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}

export function launchState(): LaunchState {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const U = require('expo-updates') as typeof import('expo-updates');
    return { isEnabled: U.isEnabled, isEmbeddedLaunch: U.isEmbeddedLaunch, updateId: U.updateId };
  } catch {
    return { isEnabled: false, isEmbeddedLaunch: true, updateId: null };
  }
}

export async function loadInstallInfo(): Promise<InstallInfo | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as InstallInfo) : null;
  } catch {
    return null;
  }
}

/** Call once per app start. */
export async function recordLaunch(now = new Date()): Promise<InstallInfo | null> {
  const stored = await loadInstallInfo();
  let next = noteLaunch(stored, launchState(), now);
  if (next) {
    const expiresAt = await readProfileExpiry();
    if (expiresAt && expiresAt !== next.expiresAt) next = { ...next, expiresAt };
  }
  if (next && next !== stored) await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
