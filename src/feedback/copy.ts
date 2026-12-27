import { Platform } from 'react-native';
import type { SoundOutcome } from '../types';

export const RETRY_COPY = {
  silence: "I didn't hear you — try again, a little louder.",
  mismatch: 'I heard a different number of syllables — try again.',
  unsure: "I couldn't tell the tone clearly — try again.",
} as const;

/** When a word was misheard, saying what was heard shows which one. */
export const retryCopy = (reason: keyof typeof RETRY_COPY, sound: SoundOutcome) =>
  reason !== 'silence' && sound.ok && sound.heard && sound.perSyllable.some((s) => s.errorType !== 'None')
    ? `I heard ${sound.heard} — try again.` : RETRY_COPY[reason];

/** A call, Siri or another app was holding the microphone. */
export const MIC_DID_NOT_START = 'The microphone didn’t start. If you’re on a call or another app is using it, end that and try again.';

export const HEARD_RIGHT_COPY = 'Every word was understood.';
/** The voice was too short or quiet to measure its tones. */
export const TONES_UNCLEAR_COPY = `${HEARD_RIGHT_COPY} The tones weren’t clear enough to check this time.`;

/** Why sounds weren't checked. Shown under a tones-only result and in the pop-up. */
export const SOUND_UNAVAILABLE_COPY = {
  offline: 'No internet, so HoneyTalk can only check your tones, not your sounds.',
  'not-downloaded': 'Sound checking isn’t on this phone yet, so only your tones were checked. Download it once in Settings → Ready for offline.',
  'not-allowed': 'Allow Speech Recognition for HoneyTalk in iOS Settings so it can check your sounds.',
  unavailable: 'Speech recognition isn’t available right now (no internet, or Dictation is turned off), so HoneyTalk can only check your tones.',
  unsupported: 'Speech recognition for this language isn’t available on this iPhone, so only your tones were checked.',
  error: 'The sound check had a problem, so only your tones were checked.',
} as const;

/** Shown when the iPhone has no voice for the language, or the web version no clip of a character. */
export const noVoiceCopy = (lang: 'mandarin' | 'cantonese') =>
  Platform.OS === 'web' ? 'The web version has no recording of this yet.'
    : lang === 'mandarin'
      ? 'No Mandarin voice on this iPhone. Add one in Settings → Accessibility → Spoken Content → Voices → Chinese (China mainland).'
      : 'No Cantonese voice on this iPhone. Add one in Settings → Accessibility → Spoken Content → Voices → Chinese (Hong Kong), e.g. Sinji.';

export const TONES_ONLY_LABEL = 'Tones only · sounds not checked';
export const FALSE_PASS_SUFFIX = 'This could be a false pass.';

/** Shown when a sound was off. When the answer counted, it also says why other characters are fine. */
export const heardAsCopy = (heard: string, counted: boolean) =>
  `Heard as ${heard || '(nothing)'}.${counted ? ' Characters that sound the same or close count too.' : ''}`;
