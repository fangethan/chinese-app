import { readings } from '../tones/readings';
import type { Language, SoundOutcome, SoundResult } from '../types';
import { splitSyllable } from '../weakspots/confusions';
import { SOUND_PASS } from './evaluate';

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

/** A character, or a syllable of pinyin: the recogniser sometimes spells a word out ("wenping" for 文凭). */
const HEARD = /(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?(?:[iu]ang|iong|iao|uai|[iuü]an|[aeio]ng|[aeiuü]n|[aeu]i|ao|ou|i[aeu]|u[aeo]|üe|er|[aeiouü])|zh|ch|sh|./gu;

/** Cantonese sounds the check mixes up: n and l, as most of Hong Kong does (a native 李 is heard as 你), and "y" for 魚 (jyu). */
const alike = (read: string | null | undefined, lang: Language) =>
  (lang === 'cantonese' ? read?.replace(/^y/, 'j').replace(/^n(?!g)/, 'l') : read);

/**
 * Compares what was heard, sound by sound, with the expected characters by how they are read, ignoring tone (tones are
 * judged from pitch): 在见 for 再见 is the right sound. `same`: is heard sound i the sound of want[j]? `close`: is at least
 * its consonant or its vowel?
 */
export function soundMatcher(transcript: string, want: string, lang: Language) {
  const read = readings(lang, transcript);
  const heard = [...transcript.toLowerCase().matchAll(HEARD)].map((m) => ({
    text: m[0], read: alike(/[a-z]/.test(m[0]) ? m[0] : read[[...transcript.slice(0, m.index)].length], lang),
  }));
  const w = [...want], wRead = readings(lang, want).map((r) => alike(r, lang));
  return {
    count: heard.length,
    same: (i: number, j: number) => heard[i].text === w[j] || (heard[i].read != null && heard[i].read === wRead[j])
      || (SAME_WORD[w[j]] ?? []).includes(heard[i].text),
    close: (i: number, j: number) => {
      const [h, x] = [heard[i].read, wRead[j]].map((r) => {
        const { initial, final } = splitSyllable(lang, r ?? '');
        return { final, start: initial || final }; // 唔 (m) is all consonant
      });
      return x.final !== '' && (h.final === x.final || h.start === x.start);
    },
  };
}

/**
 * Sound check from a transcript: each character of the item passes if its sound was heard, in order. An extra
 * character (a filler such as 嗯, a particle) or a dropped one fails only itself, not the whole word. A sound that's only
 * close counts too, in up to half of a phrase: a third of a native speaker's single syllables are misheard that way.
 * `heard` is kept so the screen can show what was recognised (e.g. a same-sounding character).
 */
export function transcriptOutcome(transcript: string, reference: string, lang: Language): SoundOutcome {
  const heard = cleanTranscript(withTwo(transcript, reference));
  const want = [...reference];
  const { count, same, close } = soundMatcher(heard, reference, lang);
  let j = 0;
  const accuracy = want.map((_, w) => {
    for (let i = j; i < count; i++) if (same(i, w)) { j = i + 1; return 100; }
    return 0;
  });
  const near = want.map((_, w) => w < count && accuracy[w] === 0 && close(w, w));
  const enough = near.filter(Boolean).length <= Math.ceil(want.length / 2);
  const perSyllable = accuracy.map((a, w): SoundResult => {
    const score = near[w] && enough ? SOUND_PASS : a;
    return { accuracy: score, errorType: score > 0 ? 'None' : 'Mispronunciation' };
  });
  // `raw`: the transcript as the recognizer wrote it (open answers match against it, e.g. "2" → 两).
  return { ok: true, perSyllable, heard, raw: transcript };
}
