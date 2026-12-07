import type { SoundOutcome, SoundResult } from '../types';

/** Strip whitespace and punctuation (CJK and ASCII) from a recognised transcript. */
export function cleanTranscript(t: string): string {
  return t.replace(/[\s\p{P}\p{S}]/gu, '');
}

/**
 * Strict sound check from a transcript: the characters heard must equal the item exactly.
 * A transcript of a different length fails every character. `heard` is kept so the
 * screen can show what was recognised (e.g. a same-sounding character).
 */
export function transcriptOutcome(transcript: string, reference: string): SoundOutcome {
  const heard = [...cleanTranscript(transcript)];
  const want = [...reference];
  const pass: SoundResult = { accuracy: 100, errorType: 'None' };
  const miss: SoundResult = { accuracy: 0, errorType: 'Mispronunciation' };
  const perSyllable = heard.length === want.length
    ? want.map((c, i) => (heard[i] === c ? { ...pass } : { ...miss }))
    : want.map(() => ({ ...miss }));
  return { ok: true, perSyllable, heard: heard.join('') };
}
