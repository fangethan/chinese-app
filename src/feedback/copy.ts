export const RETRY_COPY = {
  silence: "I didn't hear you — try again, a little louder.",
  mismatch: 'I heard a different number of syllables — try again.',
  unsure: "I couldn't tell the tone clearly — try again.",
} as const;

/** Why sounds weren't checked. Shown under a tones-only result and in the pop-up. */
export const SOUND_UNAVAILABLE_COPY = {
  offline: 'No internet, so Sheng can only check your tones, not your sounds.',
  'not-allowed': 'Allow Speech Recognition for Sheng in iOS Settings so it can check your sounds.',
  'no-key': 'Add your Azure key in Settings so Sheng can check your sounds.',
  auth: 'Sound check failed: check your Azure key in Settings.',
  quota: 'Monthly free limit reached, so only your tones were checked.',
  unsupported: 'Sound checking isn’t available for this language right now, so only your tones were checked.',
  error: 'The sound check had a problem, so only your tones were checked.',
} as const;

export const TONES_ONLY_LABEL = 'Tones only · sounds not checked';
export const FALSE_PASS_SUFFIX = 'This could be a false pass.';

/** Shown when a transcript-checked attempt failed: a same-sounding character also counts as wrong. */
export const heardAsCopy = (heard: string) =>
  `Heard as ${heard || '(nothing)'}. Sounds here are checked by the characters heard, so a same-sounding character also counts as wrong.`;
