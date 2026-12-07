import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import type { ExpoSpeechRecognitionErrorCode } from 'expo-speech-recognition';
import { transcriptOutcome } from '../feedback/transcript';
import type { Language, SoundOutcome } from '../types';

const LOCALE: Record<Language, string> = { mandarin: 'zh-CN', cantonese: 'zh-HK' };

/** The run in progress, so a new attempt can cancel it. */
let current: { cancel: () => void } | null = null;

function fromError(code: ExpoSpeechRecognitionErrorCode, ref: string): SoundOutcome {
  switch (code) {
    case 'network': return { ok: false, reason: 'offline' };
    case 'not-allowed':
    case 'service-not-allowed': return { ok: false, reason: 'not-allowed' };
    case 'language-not-supported': return { ok: false, reason: 'unsupported' };
    case 'no-speech':
    case 'speech-timeout': return transcriptOutcome('', ref); // nothing heard: fails
    default: return { ok: false, reason: 'error' };
  }
}

/**
 * Strict sound check with Apple's built-in speech recognition (design §7f).
 * Runs on the WAV Sheng already recorded. Only the top transcript counts, and the
 * recognizer is never told the expected word, so it can't be nudged into "hearing" it.
 */
export async function checkSounds(
  wavUri: string, referenceText: string, lang: Language, timeoutMs = 15000,
): Promise<SoundOutcome> {
  current?.cancel();
  let cancelled = false;
  const self = { cancel: () => { cancelled = true; } };
  current = self;

  const perm = await ExpoSpeechRecognitionModule.requestSpeechRecognizerPermissionsAsync();
  if (cancelled) return { ok: false, reason: 'error' };
  if (!perm.granted) { if (current === self) current = null; return { ok: false, reason: 'not-allowed' }; }

  return new Promise<SoundOutcome>((resolve) => {
    let done = false;
    const subs: { remove: () => void }[] = [];
    const finish = (o: SoundOutcome) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      subs.forEach((s) => s.remove());
      if (current === self) current = null;
      resolve(o);
    };
    self.cancel = () => { ExpoSpeechRecognitionModule.abort(); finish({ ok: false, reason: 'error' }); };
    const timer = setTimeout(() => self.cancel(), timeoutMs);

    subs.push(
      ExpoSpeechRecognitionModule.addListener('result', (e) => {
        if (e.isFinal) finish(transcriptOutcome(e.results[0]?.transcript ?? '', referenceText));
      }),
      ExpoSpeechRecognitionModule.addListener('nomatch', () => finish(transcriptOutcome('', referenceText))),
      ExpoSpeechRecognitionModule.addListener('error', (e) => finish(fromError(e.error, referenceText))),
      ExpoSpeechRecognitionModule.addListener('end', () => finish(transcriptOutcome('', referenceText))),
    );

    ExpoSpeechRecognitionModule.start({
      lang: LOCALE[lang],
      audioSource: { uri: wavUri },
      interimResults: false,
      maxAlternatives: 1,
      addsPunctuation: false,
      requiresOnDeviceRecognition: false,
    });
  });
}
