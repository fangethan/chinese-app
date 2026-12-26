/** 'play-and-record' while the microphone is on; 'playback' plays even when the phone is on silent (iOS Safari 16.4+). */
export function setAudioSession(type: 'playback' | 'play-and-record'): void {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}

export async function setPlaybackMode(): Promise<void> {
  setAudioSession('playback');
}
