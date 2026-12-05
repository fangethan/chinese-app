import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

let player: AudioPlayer | null = null;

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
}
