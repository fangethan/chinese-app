import { useCallback, useEffect, useState } from 'react';
import {
  AudioQuality, IOSOutputFormat,
  getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder,
  type RecordingOptions,
} from 'expo-audio';

/** 16 kHz mono 16-bit linear PCM in a WAV container (iOS picks the container from the extension). */
export const WAV_OPTIONS: RecordingOptions = {
  extension: '.wav',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 256000,
  ios: {
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.MAX,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  android: { outputFormat: 'default', audioEncoder: 'default' }, // iOS-only app
  web: {},
};

export type MicPermission = 'granted' | 'denied' | 'undetermined';

export class MicDenied extends Error {}

export function useRecorder() {
  const recorder = useAudioRecorder(WAV_OPTIONS);
  const [recording, setRecording] = useState(false);
  const [permission, setPermission] = useState<MicPermission>('undetermined');

  useEffect(() => {
    getRecordingPermissionsAsync().then((p) =>
      setPermission(p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied'));
  }, []);

  const start = useCallback(async () => {
    const p = await requestRecordingPermissionsAsync();
    if (!p.granted) { setPermission('denied'); throw new MicDenied(); }
    setPermission('granted');
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecording(true);
  }, [recorder]);

  const stop = useCallback(async (): Promise<string> => {
    await recorder.stop();
    setRecording(false);
    // back to playback mode so audio uses the loudspeaker, not the earpiece
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (!recorder.uri) throw new Error('No recording file');
    return recorder.uri;
  }, [recorder]);

  return { start, stop, recording, permission };
}
