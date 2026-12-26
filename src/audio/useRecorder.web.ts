import { useCallback, useEffect, useRef, useState } from 'react';
import { encodeWav } from './encodeWav';
import { stopPlayback } from './play';
import { setAudioSession } from './session.web';
import { stopSpeaking } from '../speech/voice';
import { beginPlaying, endPlaying, MIC } from '../speech/nowPlaying';
import { webFile } from '../web/files';
import type { MicPermission } from './useRecorder';

export class MicDenied extends Error {}

/** What the tone and sound checks expect. */
const RATE = 16000;
/** While a call, Siri or another app holds the phone's sound, recording never starts: give up after this long. */
const START_MS = 5000;

interface Mic { stream: MediaStream; ctx: AudioContext; chunks: Float32Array[] }

async function openMic(): Promise<Mic> {
  // Raw sound: the browser's voice clean-up would bend the pitch the tone check reads.
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const ctx = new AudioContext();
  const mic: Mic = { stream, ctx, chunks: [] };
  try {
    await Promise.race([
      ctx.audioWorklet.addModule(webFile('recorder.js')).then(() => ctx.resume()),
      new Promise((_, giveUp) => setTimeout(() => giveUp(new Error('The microphone did not start')), START_MS)),
    ]);
    const node = new AudioWorkletNode(ctx, 'recorder');
    node.port.onmessage = (e: MessageEvent<Float32Array>) => mic.chunks.push(e.data);
    ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination); // the node itself outputs silence
    return mic;
  } catch (e) {
    closeMic(mic);
    throw e;
  }
}

function closeMic({ stream, ctx }: Mic) {
  stream.getTracks().forEach((t) => t.stop());
  void ctx.close();
  setAudioSession('playback');
  endPlaying(MIC);
}

/** The recording at 16 kHz (the browser records at the phone's own rate, usually 48 kHz). */
async function samplesOf({ ctx, chunks }: Mic): Promise<Float32Array> {
  const length = chunks.reduce((n, c) => n + c.length, 0);
  if (!length) throw new Error('No sound came from the microphone');
  const offline = new OfflineAudioContext(1, Math.ceil((length * RATE) / ctx.sampleRate), RATE);
  const buffer = offline.createBuffer(1, length, ctx.sampleRate);
  let at = 0;
  for (const c of chunks) { buffer.copyToChannel(c as Float32Array<ArrayBuffer>, 0, at); at += c.length; }
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start();
  return (await offline.startRendering()).getChannelData(0);
}

/** Same as useRecorder.ts, with the browser's microphone. The recording is kept in memory, never sent anywhere. */
export function useRecorder() {
  const [recording, setRecording] = useState(false);
  const [permission, setPermission] = useState<MicPermission>('undetermined');
  const mic = useRef<Mic | null>(null);
  const starting = useRef(false);
  const left = useRef(false);
  const uri = useRef<string | null>(null);

  const forget = () => { if (uri.current) URL.revokeObjectURL(uri.current); uri.current = null; };

  // leaving the screen: turn the microphone off and drop the recording
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      if (mic.current) closeMic(mic.current);
      mic.current = null;
      forget();
    };
  }, []);

  const start = useCallback(async () => {
    if (starting.current || mic.current) return; // ignore double taps
    starting.current = true;
    beginPlaying(MIC); // already now: it can take a moment to open
    try {
      stopPlayback();
      stopSpeaking();
      setAudioSession('play-and-record');
      const opened = await openMic();
      if (left.current) { closeMic(opened); return; } // left while iPhone was asking for permission
      mic.current = opened;
      setPermission('granted');
      setRecording(true);
    } catch (e) {
      setAudioSession('playback');
      endPlaying(MIC);
      if (e instanceof DOMException && e.name === 'NotAllowedError') { setPermission('denied'); throw new MicDenied(); }
      throw e;
    } finally {
      starting.current = false;
    }
  }, []);

  const stop = useCallback(async (): Promise<string> => {
    const used = mic.current;
    mic.current = null;
    setRecording(false);
    if (!used) throw new Error('Not recording');
    closeMic(used);
    const wav = encodeWav(await samplesOf(used), RATE);
    forget();
    uri.current = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
    return uri.current;
  }, []);

  return { start, stop, recording, permission };
}
