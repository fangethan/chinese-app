import { useSyncExternalStore } from 'react';

/** The microphone, while it opens and records: it counts as playing, so nothing else can play into the recording. */
export const MIC = 'mic';

/** Which audio button is playing right now (one at a time across the app). */
let playing: string | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function beginPlaying(id: string): void { playing = id; notify(); }
/** Ends `id` only if it's still the one playing (a newer button may have taken over). */
export function endPlaying(id: string): void { if (playing === id) { playing = null; notify(); } }

export const isPlaying = (id: string): boolean => playing === id;

export function useIsPlaying(id: string): boolean {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => playing === id,
  );
}
