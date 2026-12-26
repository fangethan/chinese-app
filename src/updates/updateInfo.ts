/** Which code the app is running, for Settings (design §7n). */
export interface UpdateState { isEnabled: boolean; isEmbeddedLaunch: boolean; createdAt: Date | null }

export function appCodeLabel(u: UpdateState): string {
  const webBuild = process.env.EXPO_PUBLIC_BUILT_AT; // set by scripts/build-web.mjs
  if (webBuild) return `Web version · ${new Date(webBuild).toLocaleString()}`;
  if (!u.isEnabled) return 'Built-in (updates off)';
  if (u.isEmbeddedLaunch || !u.createdAt) return 'Built-in';
  return `Updated from your Mac · ${u.createdAt.toLocaleString()}`;
}

/** The running app's update state; expo-updates is loaded only here. */
export function currentUpdateState(): UpdateState {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Updates = require('expo-updates') as typeof import('expo-updates');
    return { isEnabled: Updates.isEnabled, isEmbeddedLaunch: Updates.isEmbeddedLaunch, createdAt: Updates.createdAt };
  } catch {
    return { isEnabled: false, isEmbeddedLaunch: true, createdAt: null };
  }
}
