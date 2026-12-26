import type { Language } from '../types';

/**
 * One piece of a spoken message, in English or a Chinese language. `slow` plays it slowly. `roman` is how a word or
 * character is read here (水量, shui3 liang4), for the web's clips of single characters; Apple's voice works it out.
 */
export type SpokenPart = { text: string; lang: 'en' | Language; slow?: boolean; roman?: string };

/** No installed iPhone voice for this language. */
export class VoiceUnavailable extends Error {
  /** `chineseVoices`: the Chinese voice languages this iPhone does have (for diagnostics). */
  constructor(public lang: Language, chineseVoices: string[] = []) {
    super(`No ${lang} voice installed (Chinese voices: ${chineseVoices.join(', ') || 'none'})`);
  }
}

/** The voice didn't start (iOS sometimes stays silent without reporting an error). */
export class VoiceDidNotStart extends Error {
  constructor() { super('The voice did not start'); }
}
