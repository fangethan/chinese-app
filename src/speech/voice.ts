import * as Speech from 'expo-speech';
import type { Voice } from 'expo-speech';
import type { Language } from '../types';
import { setPlaybackMode } from '../audio/session';

/** One piece of a spoken message, in English or a Chinese language. */
/** One piece of a spoken message. `slow` plays it at SLOW_RATE. */
export type SpokenPart = { text: string; lang: 'en' | Language; slow?: boolean };

/** 🐢 slow voice speed (design §7j). */
export const SLOW_RATE = 0.4;

const LOCALE: Record<'en' | Language, string> = { en: 'en-US', mandarin: 'zh-CN', cantonese: 'zh-HK' };

/** No installed iPhone voice for this language. */
export class VoiceUnavailable extends Error {
  /** `chineseVoices`: the Chinese voice languages this iPhone does have (for diagnostics). */
  constructor(public lang: Language, chineseVoices: string[] = []) {
    super(`No ${lang} voice installed (Chinese voices: ${chineseVoices.join(', ') || 'none'})`);
  }
}

const norm = (code: string) => code.replace(/_/g, '-').toLowerCase();
/** iOS names voices zh-HK, zh_HK, yue-Hant-HK…; Mandarin zh-CN or cmn-*. */
const MATCHES: Record<'en' | Language, (code: string) => boolean> = {
  en: (c) => c === 'en-us',
  mandarin: (c) => c === 'zh-cn' || c.startsWith('cmn'),
  cantonese: (c) => c === 'zh-hk' || c.startsWith('yue'),
};

/** Apple's robotic Eloquence voices, by id (iPhone app) or by name (all a browser may give). */
const ROBOTIC = /eloquence|^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i;
/** Enhanced and Premium first, robotic last. Browsers only show quality in the id. */
const rank = (v: Voice) =>
  ROBOTIC.test(v.identifier) ? -1 : String(v.quality) === 'Default' && !/premium|enhanced/i.test(v.identifier) ? 0 : 1;

/** Best installed voice for a language (Enhanced/Premium first). English falls back to any en-*. */
export function pickVoice(voices: Voice[], lang: 'en' | Language): Voice | null {
  const exact = voices.filter((v) => MATCHES[lang](norm(v.language)));
  const pool = exact.length || lang !== 'en' ? exact : voices.filter((v) => norm(v.language).startsWith('en'));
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
      language: voice?.language ?? LOCALE[lang],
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
  parts.forEach((p, i) => {
    if (p.lang !== 'en' && !chosen[i]) {
      const chinese = [...new Set(all.map((v) => v.language).filter((l) => /^(zh|yue|cmn)/i.test(l)))];
      throw new VoiceUnavailable(p.lang, chinese);
    }
  });
  const gen = ++generation;
  // Play through the loudspeaker even when the phone is on silent.
  await Promise.resolve().then(setPlaybackMode).catch(() => {});
  for (let i = 0; i < parts.length; i++) {
    if (gen !== generation) return;
    await sayOne(parts[i].text, chosen[i], parts[i].lang, parts[i].slow);
  }
}

/** The native model of a word or phrase; `slow` plays it at 0.4x. */
export function speakModel(text: string, lang: Language, opts: { slow?: boolean } = {}): Promise<void> {
  return speakParts([{ text, lang, slow: opts.slow }]);
}

export function stopSpeaking(): void {
  generation++;
  // iOS may drop queued utterances on stop without calling back: release them so nothing waits forever.
  [...pending].forEach((release) => release());
  void Speech.stop();
}

/** The voice Sheng would use for each language on this iPhone, or null if none is installed (for Settings). */
export async function installedVoices(): Promise<Record<Language, Voice | null>> {
  const all = await loadVoices();
  return { mandarin: pickVoice(all, 'mandarin'), cantonese: pickVoice(all, 'cantonese') };
}
