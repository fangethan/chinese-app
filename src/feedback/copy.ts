export const RETRY_COPY = {
  silence: "I didn't hear you — try again, a little louder.",
  mismatch: 'I heard a different number of syllables — try again.',
  unsure: "I couldn't tell the tone clearly — try again.",
} as const;

export const SOUND_UNAVAILABLE_COPY = {
  offline: 'Sound check unavailable offline — tones were still checked.',
  'no-key': 'Add your Azure key in Settings so Sheng can check your sounds.',
  auth: 'Sound check failed: check your Azure key in Settings.',
  quota: 'Monthly free limit reached — tones still checked.',
  unsupported: 'Sound scoring isn’t available for Cantonese yet — tones were still checked.',
  error: 'Sound check had a problem — tones were still checked.',
} as const;
