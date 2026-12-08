import { pinyin } from 'pinyin-pro';
import ToJyutpingModule from 'to-jyutping';
import type { PracticeItem } from '../content/types';
import type { Evaluation, Language, SoundOutcome } from '../types';

/** One kind of mistake: a tone said as another, or a consonant/vowel heard as another (design §7i). */
export interface Confusion { kind: 'tone' | 'initial' | 'final'; expected: string; heard: string }
export interface AttemptConfusions {
  mistakes: Confusion[];
  /** What the attempt got right, e.g. "tone:3", "initial:zh" — these slowly clear matching weak spots. */
  correctTargets: string[];
}

const ToJyutping = (ToJyutpingModule as any).default ?? ToJyutpingModule;

const MANDARIN_INITIAL = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])?(.*)$/;

/** y/w are spelling, not sounds: "you" is the final iou, "wei" is uei, "yu" is ü. */
const Y_W: Record<string, string> = {
  yu: 'ü', yue: 'üe', yuan: 'üan', yun: 'ün', yi: 'i', yin: 'in', ying: 'ing', ya: 'ia', yao: 'iao', ye: 'ie',
  you: 'iou', yan: 'ian', yang: 'iang', yong: 'iong', yo: 'io',
  wu: 'u', wa: 'ua', wo: 'uo', wai: 'uai', wei: 'uei', wan: 'uan', wen: 'uen', wang: 'uang', weng: 'ueng',
};
/** Every Mandarin final, as sounds (after the spelling rules are undone). */
const MANDARIN_FINALS = new Set([
  'a', 'o', 'e', 'ê', 'i', 'u', 'ü', 'er', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'ong',
  'ia', 'ie', 'iao', 'iou', 'ian', 'in', 'iang', 'ing', 'iong', 'io',
  'ua', 'uo', 'uai', 'uei', 'uan', 'uen', 'uang', 'ueng', 'üe', 'üan', 'ün',
]);

function splitMandarin(raw: string): { initial: string; final: string } {
  const base = raw.replace(/v/g, 'ü');
  if (Y_W[base]) return { initial: '', final: Y_W[base] };
  const m = MANDARIN_INITIAL.exec(base)!;
  const initial = m[1] ?? '';
  let final = m[2] ?? '';
  if (/^[jqx]$/.test(initial) && final.startsWith('u')) final = `ü${final.slice(1)}`; // ju = jü
  if (initial) final = ({ iu: 'iou', ui: 'uei', un: 'uen' } as Record<string, string>)[final] ?? final;
  return { initial, final };
}

/** A real Mandarin syllable? (Recognised characters like 嗯 "ng" are not.) */
export const isMandarinSyllable = (base: string) => MANDARIN_FINALS.has(splitMandarin(base).final);
const JYUTPING_INITIAL = /^(gw|kw|ng|[bpmfdtnlgkhzcsjw])?(.*)$/;

/** Split a toneless syllable into initial and final ("" = no consonant). Syllabic m / ng are finals. */
export function splitSyllable(lang: Language, base: string): { initial: string; final: string } {
  if (lang === 'mandarin') return splitMandarin(base);
  if (base === 'm' || base === 'ng') return { initial: '', final: base };
  const m = JYUTPING_INITIAL.exec(base)!;
  return { initial: m[1] ?? '', final: m[2] ?? '' };
}

/** Toneless reading of one character, as the dictionary gives it. */
function readingOf(lang: Language, char: string): string | null {
  if (lang === 'mandarin') {
    const r = pinyin(char, { toneType: 'none', type: 'array', v: true })[0];
    return r ? r.replace(/v/g, 'ü') : null;
  }
  const r = ToJyutping.getJyutpingList(char)[0]?.[1] as string | null | undefined;
  return r ? r.replace(/[1-6]$/, '') : null;
}

export const keyOf = (c: Confusion) => `${c.kind}:${c.expected}>${c.heard}`;

/** Mistakes and correct targets from one graded attempt. */
export function confusionsFrom(item: PracticeItem, ev: Evaluation, sound: SoundOutcome): AttemptConfusions {
  const mistakes: Confusion[] = [];
  const correctTargets: string[] = [];
  if (ev.kind !== 'graded') return { mistakes, correctTargets };
  const lang = item.lang;

  ev.verdicts.forEach((v) => {
    if (v.tone.status === 'correct') correctTargets.push(`tone:${v.tone.expected}`);
    else if (v.tone.status === 'wrong' && v.tone.detected !== null) {
      mistakes.push({ kind: 'tone', expected: String(v.tone.expected), heard: String(v.tone.detected) });
    }
  });

  // Sounds: compare with what the recognizer heard, position by position, when it heard the right number.
  const heard = sound.ok && sound.heard !== undefined ? [...sound.heard] : null;
  if (heard && heard.length === item.spoken.length) {
    item.spoken.forEach((syl, i) => {
      const want = splitSyllable(lang, syl.base);
      if (heard[i] === syl.char) {
        correctTargets.push(`initial:${want.initial}`, `final:${want.final}`);
        return;
      }
      const reading = readingOf(lang, heard[i]);
      if (!reading || (lang === 'mandarin' && !isMandarinSyllable(reading))) return;
      const got = splitSyllable(lang, reading);
      if (got.initial !== want.initial) mistakes.push({ kind: 'initial', expected: want.initial, heard: got.initial });
      else correctTargets.push(`initial:${want.initial}`);
      if (got.final !== want.final) mistakes.push({ kind: 'final', expected: want.final, heard: got.final });
      else correctTargets.push(`final:${want.final}`);
    });
  }
  return { mistakes, correctTargets };
}

/** A weak spot in plain words, e.g. "tone 3 comes out as tone 2", "zh comes out as z". */
export function describeWeakSpot(key: string, lang: Language): string {
  const m = /^(tone|initial|final):(.*)>(.*)$/.exec(key);
  if (!m) return key;
  const [, kind, a, b] = m;
  if (kind === 'tone') {
    const name = (t: string) => (lang === 'mandarin' && t === '5' ? 'the neutral tone' : `tone ${t}`);
    return `${name(a)} comes out as ${name(b)}`;
  }
  const sound = (s: string) => (s === '' ? 'no consonant' : kind === 'final' ? `-${s}` : s);
  return `${sound(a)} comes out as ${sound(b)}`;
}
