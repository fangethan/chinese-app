import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import type { ExpoSpeechRecognitionErrorCode } from 'expo-speech-recognition';
import { transcriptOutcome } from '../feedback/transcript';
import type { Language, SoundOutcome } from '../types';

const LOCALE: Record<Language, string> = { mandarin: 'zh-CN', cantonese: 'zh-HK' };
/** How long to wait for a previous run's native `end` before starting anyway. */
const END_WAIT_MS = 2000;

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** The run in progress, so a new attempt can cancel it. */
let current: { cancel: () => void } | null = null;
/** Settles when the previous run's native task has ended (its `end` event), so its late events can't reach the next run. */
let previousEnded: Promise<void> = Promise.resolve();

function fromError(code: ExpoSpeechRecognitionErrorCode, ref: string, heard: string, lang: Language): SoundOutcome {
  switch (code) {
    case 'network': return { ok: false, reason: 'offline' };
    // Permission is checked before starting, so a native not-allowed is about the mic/permission;
    // service-not-allowed is "recognizer unavailable" (offline without on-device assets, Dictation off).
    case 'not-allowed': return { ok: false, reason: 'not-allowed' };
    case 'service-not-allowed': return { ok: false, reason: 'unavailable' };
    case 'language-not-supported': return { ok: false, reason: 'unsupported' };
    case 'no-speech':
    case 'speech-timeout': return transcriptOutcome(heard, ref, lang); // judge whatever was heard (usually nothing: fails)
    default: return { ok: false, reason: 'error' };
  }
}

/** The web version's recognizer has to be loaded first (recognize.web.ts); Apple's is always there. */
export const prepareCheck = async (_lang: Language): Promise<boolean> => true;

/**
 * Strict sound check with Apple's built-in speech recognition (design §7f).
 * Runs on the WAV Sheng already recorded. Every final segment is joined (a pause mid-phrase
 * can split it), and the result is judged on the native `end`. The recognizer is never told the
 * expected word, so it can't be nudged into "hearing" it. One run at a time.
 */
export async function checkSounds(
  wavUri: string, referenceText: string, lang: Language, timeoutMs = 15000,
): Promise<SoundOutcome> {
  const first = await runCheck(wavUri, referenceText, lang, timeoutMs, false);
  // Offline (e.g. on a plane): try Apple's on-phone recognizer, which works when the iPhone has
  // this language's dictation model. If it can't, keep the original reason ("tones only").
  if (!first.ok && (first.reason === 'offline' || first.reason === 'unavailable')) {
    const onPhone = await runCheck(wavUri, referenceText, lang, timeoutMs, true);
    if (onPhone.ok) return onPhone;
  }
  return first;
}

async function runCheck(
  wavUri: string, referenceText: string, lang: Language, timeoutMs: number, onDevice: boolean,
): Promise<SoundOutcome> {
  current?.cancel();
  let cancelled = false;
  const self = { cancel: () => { cancelled = true; } };
  current = self;

  await Promise.race([previousEnded, delay(END_WAIT_MS)]);
  if (cancelled) return { ok: false, reason: 'error' };

  const perm = await ExpoSpeechRecognitionModule.requestSpeechRecognizerPermissionsAsync();
  if (cancelled) return { ok: false, reason: 'error' };
  if (!perm.granted) { if (current === self) current = null; return { ok: false, reason: 'not-allowed' }; }

  let markEnded: () => void = () => {};
  previousEnded = new Promise<void>((r) => { markEnded = r; });

  return new Promise<SoundOutcome>((resolve) => {
    let done = false;
    let ended = false;
    const finals: string[] = [];
    const heard = () => finals.join('');

    const endSub = ExpoSpeechRecognitionModule.addListener('end', () => {
      ended = true;
      endSub.remove();
      markEnded();
      finish(transcriptOutcome(heard(), referenceText, lang));
    });
    const subs: { remove: () => void }[] = [];

    function finish(o: SoundOutcome) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      subs.forEach((s) => s.remove());
      if (current === self) current = null;
      if (!ended) {
        // Stop the native task and keep listening for its `end`, so it can't leak into the next run.
        ExpoSpeechRecognitionModule.abort();
        setTimeout(() => { endSub.remove(); markEnded(); }, END_WAIT_MS);
      }
      resolve(o);
    }

    self.cancel = () => finish({ ok: false, reason: 'error' });
    const timer = setTimeout(() => self.cancel(), timeoutMs);

    subs.push(
      ExpoSpeechRecognitionModule.addListener('result', (e) => {
        if (e.isFinal) finals.push(e.results[0]?.transcript ?? '');
      }),
      ExpoSpeechRecognitionModule.addListener('nomatch', () => finish(transcriptOutcome(heard(), referenceText, lang))),
      ExpoSpeechRecognitionModule.addListener('error', (e) => finish(fromError(e.error, referenceText, heard(), lang))),
    );

    try {
      ExpoSpeechRecognitionModule.start({
        lang: LOCALE[lang],
        audioSource: { uri: wavUri },
        interimResults: false,
        maxAlternatives: 1,
        addsPunctuation: false,
        requiresOnDeviceRecognition: onDevice,
      });
    } catch {
      finish({ ok: false, reason: 'error' });
    }
  });
}
