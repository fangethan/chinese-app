/** Loudspeaker playback that ignores the ring/silent switch (iOS mutes the default audio mode when silent). */
export const PLAYBACK_MODE = { allowsRecording: false, playsInSilentMode: true } as const;

/** Switch to playback mode. expo-audio is loaded only when sound actually plays. */
export function setPlaybackMode(): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { setAudioModeAsync } = require('expo-audio') as typeof import('expo-audio');
  return setAudioModeAsync(PLAYBACK_MODE);
}
