import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * When this copy of the app was installed (UX & infrastructure review §2.7): a free Apple ID signs the app
 * for 7 days, so the app warns before it stops opening.
 */
export interface InstallInfo { installedAt: string; embeddedId: string }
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

export function daysLeft(info: InstallInfo, now: Date): number {
  const used = Math.floor((now.getTime() - new Date(info.installedAt).getTime()) / DAY);
  return Math.max(0, SIGNING_DAYS - used);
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
  const next = noteLaunch(stored, launchState(), now);
  if (next && next !== stored) await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
