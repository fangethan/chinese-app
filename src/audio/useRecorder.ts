import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioQuality, IOSOutputFormat,
  getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder,
  type RecordingOptions,
} from 'expo-audio';
import { stopPlayback } from './play';
import { PLAYBACK_MODE } from './session';
import { stopSpeaking } from '../speech/voice';
import { beginPlaying, endPlaying, MIC } from '../speech/nowPlaying';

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
  const recordingRef = useRef(false);
  const startingRef = useRef(false);

  useEffect(() => {
    getRecordingPermissionsAsync().then((p) =>
      setPermission(p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied'));
  }, []);

  // leaving the screen mid-recording: stop and put audio back on the loudspeaker
  useEffect(() => () => {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    endPlaying(MIC);
    recorder.stop().catch(() => {}).finally(() => setAudioModeAsync(PLAYBACK_MODE).catch(() => {}));
  }, [recorder]);

  const start = useCallback(async () => {
    if (startingRef.current || recordingRef.current) return; // ignore double taps
    startingRef.current = true;
    beginPlaying(MIC); // already now: it can take a moment to open
    try {
      const p = await requestRecordingPermissionsAsync();
      if (!p.granted) { setPermission('denied'); throw new MicDenied(); }
      setPermission('granted');
      stopPlayback();
      stopSpeaking();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recordingRef.current = true;
      setRecording(true);
    } finally {
      startingRef.current = false;
      if (!recordingRef.current) endPlaying(MIC);
    }
  }, [recorder]);

  const stop = useCallback(async (): Promise<string> => {
    recordingRef.current = false;
    endPlaying(MIC);
    setRecording(false);
    try {
      await recorder.stop();
    } finally {
      // back to playback mode so audio uses the loudspeaker, not the earpiece
      await setAudioModeAsync(PLAYBACK_MODE);
    }
    if (!recorder.uri) throw new Error('No recording file');
    return recorder.uri;
  }, [recorder]);

  return { start, stop, recording, permission };
}
