export const RETRY_COPY = {
  silence: "I didn't hear you — try again, a little louder.",
  mismatch: 'I heard a different number of syllables — try again.',
  unsure: "I couldn't tell the tone clearly — try again.",
} as const;

/** Why sounds weren't checked. Shown under a tones-only result and in the pop-up. */
export const SOUND_UNAVAILABLE_COPY = {
  offline: 'No internet, so HoneyTalk can only check your tones, not your sounds.',
  'not-allowed': 'Allow Speech Recognition for HoneyTalk in iOS Settings so it can check your sounds.',
  unavailable: 'Speech recognition isn’t available right now (no internet, or Dictation is turned off), so HoneyTalk can only check your tones.',
  unsupported: 'Speech recognition for this language isn’t available on this iPhone, so only your tones were checked.',
  error: 'The sound check had a problem, so only your tones were checked.',
} as const;

/** Shown when the iPhone has no voice for the language. */
export const noVoiceCopy = (lang: 'mandarin' | 'cantonese') =>
  lang === 'mandarin'
    ? 'No Mandarin voice on this iPhone. Add one in Settings → Accessibility → Spoken Content → Voices → Chinese (China mainland).'
    : 'No Cantonese voice on this iPhone. Add one in Settings → Accessibility → Spoken Content → Voices → Chinese (Hong Kong), e.g. Sinji.';

export const TONES_ONLY_LABEL = 'Tones only · sounds not checked';
export const FALSE_PASS_SUFFIX = 'This could be a false pass.';

/** Shown when an attempt failed: a same-sounding character also counts as wrong. */
export const heardAsCopy = (heard: string) =>
  `Heard as ${heard || '(nothing)'}. Sounds here are checked by the characters heard, so a same-sounding character also counts as wrong.`;
