import type { Evaluation, Language } from '../types';
import { romanizeWithTone, toneDescription, toneOrdinal } from '../tones/describe';
import type { SpokenPart } from '../speech/voice';
import { passes } from './evaluate';

/**
 * Text shown + parts spoken when the attempt has errors: every syllable that didn't pass, in order. A wrong tone is
 * explained; a syllable whose sound was off is played again. An attempt that counts anyway gets the tip as text only.
 * Null when every syllable passed.
 */
export function buildCorrection(
  lang: Language, ev: Extract<Evaluation, { kind: 'graded' }>,
): { text: string; spoken: SpokenPart[] } | null {
  const failed = ev.verdicts.filter((v) => !v.pass);
  if (failed.length === 0) return null;
  const toneError = failed.some((v) => v.tone.status === 'wrong' && v.tone.detected !== null);
  const counts = passes(ev);
  const opener = counts ? 'That counts. To sound better:' : toneError ? 'Not quite.' : 'Close.';
  const text: string[] = [opener];
  const spoken: SpokenPart[] = [{ text: opener, lang: 'en' }];

  for (const v of failed) {
    const { char, base, tone } = v.syllable;
    const right = romanizeWithTone(lang, base, tone);
    const sound: SpokenPart = { text: char, lang, roman: `${base}${tone}` };
    if (v.tone.status === 'wrong' && v.tone.detected !== null) {
      const ord = toneOrdinal(tone, lang);
      const desc = toneDescription(lang, tone);
      text.push(`${char} should be ${ord} tone, ${desc}: ${right}. You said ${romanizeWithTone(lang, base, v.tone.detected)}.`);
      spoken.push(
        sound, { text: `should be ${ord} tone, ${desc}.`, lang: 'en' },
        { text: `You said it with a ${toneOrdinal(v.tone.detected, lang)} tone. Listen.`, lang: 'en' }, sound,
      );
    } else {
      text.push(`Listen to ${char} again: ${right}.`);
      spoken.push({ text: 'Listen to', lang: 'en' }, sound, { text: 'again.', lang: 'en' }, sound);
    }
  }
  return { text: text.join(' '), spoken: counts ? [] : spoken };
}
