import type { Evaluation, SoundOutcome, SoundResult, Syllable, SyllableVerdict, ToneResult } from '../types';
import type { SegmentResult } from '../pitch/segment';

/** Sound pass mark (0–100): what a sound that is only close gets (see transcriptOutcome). */
export const SOUND_PASS = 80;
const MISSING: SoundResult = { accuracy: 0, errorType: 'Omission' };

const soundOk = (s: SoundResult | null) => !s || (s.accuracy >= SOUND_PASS && s.errorType === 'None');

/**
 * Merge tone and sound results into per-syllable verdicts. Learners speak slowly and unevenly, so a syllable whose
 * tone couldn't be judged gets the benefit of the doubt, as long as most of the attempt could be judged or every word
 * of a phrase was heard right. A word of one syllable is its tone, so that must fit as far as can be told.
 */
export function evaluate(
  syllables: Syllable[], seg: SegmentResult, tones: ToneResult[] | null, sound: SoundOutcome,
): Evaluation {
  const judged = tones?.length === syllables.length && tones.filter((t) => t.status === 'unsure').length * 2 <= tones.length;
  const understood = sound.ok && (syllables.length > 1 || tones?.[0].detected === syllables[0].tone)
    && syllables.every((_, i) => soundOk(sound.perSyllable[i] ?? MISSING));
  if (!understood && !(seg.ok && judged)) return { kind: 'retry', reason: seg.ok ? 'unsure' : seg.reason };
  const verdicts: SyllableVerdict[] = syllables.map((syllable, i) => {
    const tone: ToneResult = tones?.[i]
      ?? { expected: syllable.tone, detected: null, confidence: 0, status: 'unsure', contour: [], target: [] };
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
 * Does the attempt count as right? Every syllable passed, or every word was heard right and not every tone was off: people
 * would understand, and even a native speaker's tones are misjudged now and then. The slips are still shown as a tip.
 */
export function passes(ev: Extract<Evaluation, { kind: 'graded' }>): boolean {
  const off = ev.verdicts.filter((v) => !v.pass).length;
  return off === 0 || (ev.soundChecked && ev.verdicts.every((v) => soundOk(v.sound)) && off < ev.verdicts.length);
}
