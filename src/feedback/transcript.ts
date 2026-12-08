import type { SoundOutcome, SoundResult } from '../types';

const DIGITS = '零一二三四五六七八九';

/** 0–99 as Chinese numerals (the recognizer may write 八 as "8"); larger numbers digit by digit. */
function numerals(n: string): string {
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

/**
 * Strict sound check from a transcript: the characters heard must equal the item exactly.
 * A transcript of a different length fails every character. `heard` is kept so the
 * screen can show what was recognised (e.g. a same-sounding character).
 */
export function transcriptOutcome(transcript: string, reference: string): SoundOutcome {
  // "两个" is often written "2个": a lone 2 stands for 两/兩 when the item has one.
  const two = [...reference].find((c) => c === '两' || c === '兩');
  const raw = two ? transcript.replace(/(?<![0-9])2(?![0-9])/g, two) : transcript;
  const heard = [...cleanTranscript(raw)];
  const want = [...reference];
  const pass: SoundResult = { accuracy: 100, errorType: 'None' };
  const miss: SoundResult = { accuracy: 0, errorType: 'Mispronunciation' };
  const perSyllable = heard.length === want.length
    ? want.map((c, i) => (heard[i] === c ? { ...pass } : { ...miss }))
    : want.map(() => ({ ...miss }));
  return { ok: true, perSyllable, heard: heard.join('') };
}
