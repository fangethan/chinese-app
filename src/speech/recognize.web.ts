import { decodeWav } from '../audio/wav';
import { readRecording } from '../audio/readRecording';
import { logEvent } from '../diagnostics/log';
import { transcriptOutcome } from '../feedback/transcript';
import { wordCheckOffline } from '../offline/wordCheck.web';
import { webFile } from '../web/files';
import { DATA_PARTS, MODEL } from './wordCheckModel';
import type { Language, SoundOutcome } from '../types';

/** One recognizer at a time, for one language: two would not fit in a phone's memory. */
let live: { lang: Language; worker: Worker } | null = null;

function stopWorker() { live?.worker.terminate(); live = null; }

function workerFor(lang: Language): Worker {
  if (live?.lang === lang) return live.worker;
  stopWorker();
  const worker = new Worker(webFile('wordCheck.js'));
  worker.postMessage({ ...MODEL, parts: DATA_PARTS, folder: webFile('sensevoice/'), language: lang === 'mandarin' ? 'zh' : 'yue' });
  live = { lang, worker };
  return worker;
}

function hear(samples: Float32Array, lang: Language, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => { port1.close(); reject(new Error('Word check timed out')); }, timeoutMs);
    port1.onmessage = ({ data }: MessageEvent<{ text?: string; error?: string }>) => {
      clearTimeout(timer);
      port1.close();
      if (data.text === undefined) reject(new Error(data.error)); else resolve(data.text);
    };
    workerFor(lang).postMessage(samples, [port2]);
  });
}

/** Loads the recognizer (a few seconds) unless it is loaded already. False if it isn't on this phone yet. */
export async function prepareCheck(lang: Language): Promise<boolean> {
  if (live?.lang === lang) return true;
  if (!(await wordCheckOffline())) return false;
  workerFor(lang);
  return true;
}

/**
 * Same as recognize.ts, with SenseVoice running on the phone: nothing is sent anywhere. Like there, it is never told
 * the expected word.
 */
export async function checkSounds(
  wavUri: string, referenceText: string, lang: Language, timeoutMs = 30000,
): Promise<SoundOutcome> {
  try {
    if (!(await prepareCheck(lang))) return { ok: false, reason: 'not-downloaded' };
    const { samples } = decodeWav(await readRecording(wavUri));
    return transcriptOutcome(await hear(samples, lang, timeoutMs), referenceText, lang);
  } catch (e) {
    stopWorker(); // the next attempt starts a fresh one
    logEvent('error', { where: 'word-check', message: e instanceof Error ? e.message : String(e) });
    return { ok: false, reason: 'error' };
  }
}
