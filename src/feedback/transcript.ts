import type { SoundOutcome, SoundResult } from '../types';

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

/**
 * Other ways dictation spells the same spoken word (expected → also accepted). Only spellings,
 * never a different sound: 喇/啦 laa3, 呀/啊 aa3, 嘢/野 je5, 哋/地 dei6, 週/周 zau1,
 * 伙記/夥計 fo2 gei3, 埋單/買單 (dictation's spelling of maai4 daan1),
 * 鍾意/中意/鐘意 zung1 ji3, 麵/面 min6, 他/她 tā, 枝/支 zi1, 瞓/訓 fan3, 返/翻 faan1, 畀/俾 bei2,
 * and the Cantonese sentence particles.
 */
const SAME_WORD: Record<string, string[]> = {
  喇: ['啦'], 呀: ['啊', '吖'], 嘢: ['野'], 哋: ['地'], 週: ['周'], 伙: ['夥'], 記: ['計'], 埋: ['買'],
  鍾: ['中', '鐘'], 麵: ['面'],
  她: ['他'], 他: ['她'], 枝: ['支'], 瞓: ['訓'], 返: ['翻'], 畀: ['俾'],
  // Sentence particles: dictation's usual spellings (the particle's exact tone isn't what's being practised).
  啦: ['喇'], 喎: ['喔'], 囉: ['咯', '嘍'], 㗎: ['架', '嘎'],
};
export const sameChar = (heard: string, want: string) => heard === want || (SAME_WORD[want] ?? []).includes(heard);

/**
 * Sound check from a transcript: each character of the item passes if it was heard, in order. An extra
 * character (a filler such as 嗯, a particle) or a dropped one fails only itself, not the whole word. `heard`
 * is kept so the screen can show what was recognised (e.g. a same-sounding character).
 */
export function transcriptOutcome(transcript: string, reference: string): SoundOutcome {
  const heard = [...cleanTranscript(withTwo(transcript, reference))];
  const want = [...reference];
  const pass: SoundResult = { accuracy: 100, errorType: 'None' };
  const miss: SoundResult = { accuracy: 0, errorType: 'Mispronunciation' };
  let j = 0;
  const perSyllable = want.map((c) => {
    const k = heard.findIndex((h, i) => i >= j && sameChar(h, c));
    if (k < 0) return { ...miss };
    j = k + 1;
    return { ...pass };
  });
  // `raw`: the transcript as the recognizer wrote it (open answers match against it, e.g. "2" → 两).
  return { ok: true, perSyllable, heard: heard.join(''), raw: transcript };
}
