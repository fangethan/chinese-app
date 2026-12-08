import * as Speech from 'expo-speech';
import type { Voice } from 'expo-speech';
import type { Language } from '../types';
import { setPlaybackMode } from '../audio/session';

/** One piece of a spoken message, in English or a Chinese language. */
/** One piece of a spoken message. `slow` plays it at SLOW_RATE. */
export type SpokenPart = { text: string; lang: 'en' | Language; slow?: boolean };

/** 🐢 slow voice speed (design §7j). */
export const SLOW_RATE = 0.6;

const LOCALE: Record<'en' | Language, string> = { en: 'en-US', mandarin: 'zh-CN', cantonese: 'zh-HK' };

/** No installed iPhone voice for this language. */
export class VoiceUnavailable extends Error {
  constructor(public lang: Language) { super(`No ${lang} voice installed`); }
}

const rank = (v: Voice) => (String(v.quality) === 'Default' ? 0 : 1);

/** Best installed voice for a language (Enhanced/Premium first). English falls back to any en-*. */
export function pickVoice(voices: Voice[], lang: 'en' | Language): Voice | null {
  const exact = voices.filter((v) => v.language === LOCALE[lang]);
  const pool = exact.length || lang !== 'en' ? exact : voices.filter((v) => v.language.startsWith('en'));
  return [...pool].sort((a, b) => rank(b) - rank(a))[0] ?? null;
}

/** The voice didn't start (iOS sometimes stays silent without reporting an error). */
export class VoiceDidNotStart extends Error {
  constructor() { super('The voice did not start'); }
}
/** How long to wait for iOS to start speaking before giving up. */
const START_TIMEOUT_MS = 4000;

let voices: Promise<Voice[]> | null = null;
const loadVoices = () => (voices ??= Speech.getAvailableVoicesAsync());
export function resetVoicesForTests(): void { voices = null; }

/** Bumped by stopSpeaking() so a sequence in progress stops after the current part. */
let generation = 0;
/** Utterances still waiting for a native callback; stopSpeaking() releases them all. */
const pending = new Set<() => void>();

function sayOne(text: string, voice: Voice | null, lang: 'en' | Language, slow = false): Promise<void> {
  return new Promise((resolve, reject) => {
    let started = false;
    const timer = setTimeout(() => {
      if (started) return;
      pending.delete(release);
      void Speech.stop();
      reject(new VoiceDidNotStart());
    }, START_TIMEOUT_MS);
    const release = () => { clearTimeout(timer); pending.delete(release); resolve(); };
    pending.add(release);
    Speech.speak(text, {
      language: LOCALE[lang],
      voice: voice?.identifier,
      rate: slow ? SLOW_RATE : undefined,
      onStart: () => { started = true; clearTimeout(timer); },
      onDone: release,
      onStopped: release,
      onError: (e) => { clearTimeout(timer); pending.delete(release); reject(e); },
    });
  });
}

/** Speak parts one after another with built-in iPhone voices (works offline). */
export async function speakParts(parts: SpokenPart[]): Promise<void> {
  const all = await loadVoices();
  const chosen = parts.map((p) => pickVoice(all, p.lang));
  parts.forEach((p, i) => { if (p.lang !== 'en' && !chosen[i]) throw new VoiceUnavailable(p.lang); });
  const gen = ++generation;
  // Play through the loudspeaker even when the phone is on silent.
  await Promise.resolve().then(setPlaybackMode).catch(() => {});
  for (let i = 0; i < parts.length; i++) {
    if (gen !== generation) return;
    await sayOne(parts[i].text, chosen[i], parts[i].lang, parts[i].slow);
  }
}

/** The native model of a word or phrase; `slow` plays it at 0.6x. */
export function speakModel(text: string, lang: Language, opts: { slow?: boolean } = {}): Promise<void> {
  return speakParts([{ text, lang, slow: opts.slow }]);
}

export function stopSpeaking(): void {
  generation++;
  // iOS may drop queued utterances on stop without calling back: release them so nothing waits forever.
  [...pending].forEach((release) => release());
  void Speech.stop();
}
