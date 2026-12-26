import type { Evaluation, Language } from '../types';
import { romanizeWithTone, toneDescription, toneOrdinal } from '../tones/describe';
import type { SpokenPart } from '../speech/voice';
import { passes } from './evaluate';

/**
 * Text shown + parts spoken when the attempt has errors: every syllable that didn't pass, in order. A wrong tone is
 * explained; a syllable whose sound was off is played again. An attempt that counts anyway gets the tip as text only,
 * and that includes sounds that were only close. Null when there's nothing to say.
 */
export function buildCorrection(
  lang: Language, ev: Extract<Evaluation, { kind: 'graded' }>,
): { text: string; spoken: SpokenPart[] } | null {
  const counts = passes(ev);
  const failed = ev.verdicts.filter((v) => !v.pass || (counts && v.sound && v.sound.accuracy < 100));
  if (failed.length === 0) return null;
  const opener = counts ? 'That counts. To sound better:' : 'Not quite.';
  const text: string[] = [opener];
  const spoken: SpokenPart[] = [{ text: opener, lang: 'en' }];

  for (const v of failed) {
    const { char, base, tone } = v.syllable;
    const right = romanizeWithTone(lang, base, tone);
    const sound: SpokenPart = { text: char, lang, roman: `${base}${tone}` };
    if (v.tone.status === 'wrong') {
      const ord = toneOrdinal(tone, lang);
      const desc = toneDescription(lang, tone);
      const said = v.tone.detected;
      text.push(`${char} should be ${ord} tone, ${desc}: ${right}.`);
      spoken.push(sound, { text: `should be ${ord} tone, ${desc}.`, lang: 'en' });
      if (said !== null) {
        text.push(`You said ${romanizeWithTone(lang, base, said)}.`);
        spoken.push({ text: `You said it with a ${toneOrdinal(said, lang)} tone. Listen.`, lang: 'en' });
      }
      spoken.push(sound);
    } else {
      text.push(`Listen to ${char} again: ${right}.`);
      spoken.push({ text: 'Listen to', lang: 'en' }, sound, { text: 'again.', lang: 'en' }, sound);
    }
  }
  return { text: text.join(' '), spoken: counts ? [] : spoken };
}
