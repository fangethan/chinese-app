import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

let player: AudioPlayer | null = null;
/** Releases whoever is waiting on playUriToEnd when playback is stopped early. */
let stopWaiting: (() => void) | null = null;

/** Play a local file through one shared player (stops whatever was playing). */
export function playUri(uri: string): void {
  if (!player) player = createAudioPlayer({ uri });
  else player.replace({ uri });
  player.seekTo(0);
  player.play();
}

/** Stop any playback, e.g. before recording so the app doesn't record itself. */
export function stopPlayback(): void {
  player?.pause();
  stopWaiting?.();
}

/** Play a local file and resolve when it has finished (or after `maxMs`, or when playback is stopped). */
export function playUriToEnd(uri: string, maxMs = 30000): Promise<void> {
  playUri(uri);
  const p = player!;
  return new Promise<void>((resolve) => {
    let sub: { remove: () => void } | null = null;
    const done = () => { clearTimeout(timer); sub?.remove(); stopWaiting = null; resolve(); };
    const timer = setTimeout(done, maxMs);
    stopWaiting = done;
    sub = p.addListener('playbackStatusUpdate', (s) => { if (s.didJustFinish) done(); });
  });
}