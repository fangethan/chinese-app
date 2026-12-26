import type { Evaluation, SoundOutcome, SoundResult, Syllable, SyllableVerdict, ToneResult } from '../types';
import type { SegmentResult } from '../pitch/segment';

/** Online sound pass mark (0–100). Strict on purpose: see design §7d. */
export const SOUND_PASS = 80;
/** When every word was heard right, one tone in this many may be off: people would still understand. */
const TONES_PER_SLIP = 3;
const MISSING: SoundResult = { accuracy: 0, errorType: 'Omission' };

const soundOk = (s: SoundResult | null) => !s || (s.accuracy >= SOUND_PASS && s.errorType === 'None');

/**
 * Merge tone and sound results into per-syllable verdicts. Learners speak slowly and unevenly, so a syllable whose
 * tone couldn't be judged gets the benefit of the doubt, as long as most of the attempt could be judged.
 */
export function evaluate(
  syllables: Syllable[], seg: SegmentResult, tones: ToneResult[] | null, sound: SoundOutcome,
): Evaluation {
  if (!seg.ok) return { kind: 'retry', reason: seg.reason };
  if (!tones || tones.length !== syllables.length || tones.filter((t) => t.status === 'unsure').length * 2 > tones.length) {
    return { kind: 'retry', reason: 'unsure' };
  }
  const verdicts: SyllableVerdict[] = syllables.map((syllable, i) => {
    const tone = tones[i];
    // When sounds were checked, a syllable with no result counts as missing. Offline, only tones are judged.
    const s = sound.ok ? sound.perSyllable[i] ?? MISSING : null;
    return { syllable, tone, sound: s, pass: tone.status !== 'wrong' && soundOk(s) };
  });
  const points = verdicts.map((v) => {
    const t = v.tone.status !== 'wrong' ? 50 : 0;
    return t + (v.sound ? v.sound.accuracy / 2 : t);
  });
  const score = Math.round(points.reduce((a, b) => a + b, 0) / points.length);

  return { kind: 'graded', verdicts, score, soundChecked: sound.ok };
}

/**
 * Does the attempt count as right? Every syllable passed, or every word was heard right and only the odd tone was off.
 * Words of one or two syllables get no allowance: there, the tone is what tells one word from another.
 */
export function passes(ev: Extract<Evaluation, { kind: 'graded' }>): boolean {
  const off = ev.verdicts.filter((v) => !v.pass);
  if (off.length === 0) return true;
  return ev.soundChecked && ev.verdicts.every((v) => soundOk(v.sound)) && off.length * TONES_PER_SLIP <= ev.verdicts.length;
}
