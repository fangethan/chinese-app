import type { Evaluation, Language } from '../types';
import { romanizeWithTone, toneDescription, toneOrdinal } from '../tones/describe';
import type { SpokenPart } from '../speech/voice';

export const VOICES: Record<Language, string> = { mandarin: 'zh-CN-XiaoxiaoNeural', cantonese: 'zh-HK-HiuGaaiNeural' };
export const NARRATOR = 'en-US-JennyNeural';
export const LOCALE_TAG: Record<Language, string> = { mandarin: 'zh-CN', cantonese: 'zh-HK' };

export const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const en = (t: string) => `<voice name="${NARRATOR}">${escapeXml(t)}</voice>`;
const zh = (lang: Language, t: string) =>
  `<voice name="${VOICES[lang]}"><lang xml:lang="${LOCALE_TAG[lang]}">${escapeXml(t)}</lang></voice>`;
const speak = (body: string) =>
  `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">${body}</speak>`;

/** SSML for the native model of a phrase. */
export function modelSsml(lang: Language, text: string): string {
  return speak(zh(lang, text));
}

/** Text shown + SSML spoken when the attempt has an error. Null when everything passed. */
export function buildCorrection(
  lang: Language, ev: Extract<Evaluation, { kind: 'graded' }>,
): { text: string; ssml: string; spoken: SpokenPart[] } | null {
  if (ev.worst === null) return null;
  const v = ev.verdicts[ev.worst];
  const { char, base, tone } = v.syllable;
  const right = romanizeWithTone(lang, base, tone);
  const pause = '<break time="300ms"/>';

  if (v.tone.status === 'wrong' && v.tone.detected !== null) {
    const ord = toneOrdinal(tone, lang);
    const desc = toneDescription(lang, tone);
    const said = romanizeWithTone(lang, base, v.tone.detected);
    return {
      text: `Not quite. ${char} should be ${ord} tone, ${desc}: ${right}. You said ${said}.`,
      ssml: speak(
        en('Not quite.') + zh(lang, char) + en(`should be ${ord} tone, ${desc}.`) +
        en(`You said it with a ${toneOrdinal(v.tone.detected, lang)} tone. Listen.`) + pause + zh(lang, char),
      ),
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
    ssml: speak(en('Close. Listen to') + zh(lang, char) + en('again.') + pause + zh(lang, char)),
    spoken: [
      { text: 'Close. Listen to', lang: 'en' }, { text: char, lang },
      { text: 'again.', lang: 'en' }, { text: char, lang },
    ],
  };
}
