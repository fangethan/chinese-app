import type { Evaluation, Language } from '../types';
import { romanizeWithTone, toneDescription, toneOrdinal } from '../tones/describe';
import type { SpokenPart } from '../speech/voice';

/** Text shown + parts spoken when the attempt has an error. Null when everything passed. */
export function buildCorrection(
  lang: Language, ev: Extract<Evaluation, { kind: 'graded' }>,
): { text: string; spoken: SpokenPart[] } | null {
  if (ev.worst === null) return null;
  const v = ev.verdicts[ev.worst];
  const { char, base, tone } = v.syllable;
  const right = romanizeWithTone(lang, base, tone);

  if (v.tone.status === 'wrong' && v.tone.detected !== null) {
    const ord = toneOrdinal(tone, lang);
    const desc = toneDescription(lang, tone);
    const said = romanizeWithTone(lang, base, v.tone.detected);
    return {
      text: `Not quite. ${char} should be ${ord} tone, ${desc}: ${right}. You said ${said}.`,
      spoken: [
        { text: 'Not quite.', lang: 'en' }, { text: char, lang },
        { text: `should be ${ord} tone, ${desc}.`, lang: 'en' },
        { text: `You said it with a ${toneOrdinal(v.tone.detected, lang)} tone. Listen.`, lang: 'en' },
        { text: char, lang },
      ],
    };
  }
  return {
    text: `Close. Listen to ${char} again: ${right}.`,
    spoken: [
      { text: 'Close. Listen to', lang: 'en' }, { text: char, lang },
      { text: 'again.', lang: 'en' }, { text: char, lang },
    ],
  };
}
