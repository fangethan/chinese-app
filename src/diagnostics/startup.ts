import { flushLog, logEvent } from './log';
import { recordLaunch, launchState } from '../updates/install';

let started = false;

/** Once per app start: record crashes outside React, and which code this launch runs. */
export function startDiagnostics(): void {
  if (started) return;
  started = true;
  const g = globalThis as unknown as { ErrorUtils?: { getGlobalHandler: () => (e: Error, fatal?: boolean) => void; setGlobalHandler: (h: (e: Error, fatal?: boolean) => void) => void } };
  const previous = g.ErrorUtils?.getGlobalHandler();
  g.ErrorUtils?.setGlobalHandler((e, fatal) => {
    logEvent('crash', { message: e?.message, fatal: !!fatal, stack: e?.stack?.split('\n').slice(0, 4).join(' | ') });
    void flushLog().catch(() => {});
    previous?.(e, fatal);
  });
  const s = launchState();
  logEvent('launch', { updates: s.isEnabled, builtIn: s.isEmbeddedLaunch });
  void recordLaunch().catch(() => {});
}
