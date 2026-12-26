import { readings } from '../tones/readings';
import type { Language, SoundOutcome, SoundResult } from '../types';

const DIGITS = '零一二三四五六七八九';

/** 0–99 as Chinese numerals (the recognizer may write 八 as "8"); larger numbers digit by digit. */
export function numerals(n: string): string {
  const v = Number(n);
  if (n.length > 2 || !Number.isFinite(v)) return [...n].map((d) => DIGITS[Number(d)]).join('');
  if (v < 10) return DIGITS[v];
  const tens = Math.floor(v / 10), ones = v % 10;
  return `${tens === 1 ? '' : DIGITS[tens]}十${ones === 0 ? '' : DIGITS[ones]}`;
}

/** Strip whitespace and punctuation (CJK and ASCII) and turn digits into numerals. */
export function cleanTranscript(t: string): string {
  return t.replace(/[\s\p{P}\p{S}]/gu, '').replace(/[0-9]+/g, numerals);
}

/** "两个" is often written "2个": a lone 2 stands for 两/兩 when the expected text has one. */
export function withTwo(transcript: string, reference: string): string {
  const two = [...reference].find((c) => c === '两' || c === '兩');
  return two ? transcript.replace(/(?<![0-9])2(?![0-9])/g, two) : transcript;
}

/** Cantonese spellings dictation uses whose dictionary reading differs from the word's (expected → also accepted). */
const SAME_WORD: Record<string, string[]> = { 記: ['計'], 喎: ['喔'], 囉: ['咯', '嘍'] };

/**
 * Compares heard characters with expected ones by how they are read, ignoring tone (tones are judged from pitch):
 * 在见 for 再见 is the right sound. Returns "does heard[i] sound like want[j]?".
 */
export function soundMatcher(heard: string, want: string, lang: Language): (i: number, j: number) => boolean {
  const h = [...heard], w = [...want];
  const hRead = readings(lang, heard), wRead = readings(lang, want);
  return (i, j) => h[i] === w[j] || (hRead[i] != null && hRead[i] === wRead[j]) || (SAME_WORD[w[j]] ?? []).includes(h[i]);
}

/**
 * Sound check from a transcript: each character of the item passes if its sound was heard, in order. An extra
 * character (a filler such as 嗯, a particle) or a dropped one fails only itself, not the whole word. `heard`
 * is kept so the screen can show what was recognised (e.g. a same-sounding character).
 */
export function transcriptOutcome(transcript: string, reference: string, lang: Language): SoundOutcome {
  const heard = [...cleanTranscript(withTwo(transcript, reference))];
  const want = [...reference];
  const pass: SoundResult = { accuracy: 100, errorType: 'None' };
  const miss: SoundResult = { accuracy: 0, errorType: 'Mispronunciation' };
  const same = soundMatcher(heard.join(''), reference, lang);
  let j = 0;
  const perSyllable = want.map((_, w) => {
    const k = heard.findIndex((_h, i) => i >= j && same(i, w));
    if (k < 0) return { ...miss };
    j = k + 1;
    return { ...pass };
  });
  // `raw`: the transcript as the recognizer wrote it (open answers match against it, e.g. "2" → 两).
  return { ok: true, perSyllable, heard: heard.join(''), raw: transcript };
}
