import type { Evaluation, SoundOutcome, SoundResult, Syllable, SyllableVerdict, ToneResult } from '../types';
import type { SegmentResult } from '../pitch/segment';

/** Online sound pass mark (0–100). Strict on purpose: see design §7d. */
export const SOUND_PASS = 80;
const MISSING: SoundResult = { accuracy: 0, errorType: 'Omission' };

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
    const soundOk = !s || (s.accuracy >= SOUND_PASS && s.errorType === 'None');
    return { syllable, tone, sound: s, pass: tone.status !== 'wrong' && soundOk };
  });
  const points = verdicts.map((v) => {
    const t = v.tone.status !== 'wrong' ? 50 : 0;
    return t + (v.sound ? v.sound.accuracy / 2 : t);
  });
  const score = Math.round(points.reduce((a, b) => a + b, 0) / points.length);

  let worst: number | null = verdicts.findIndex((v) => v.tone.status === 'wrong');
  if (worst < 0) {
    worst = null;
    verdicts.forEach((v, i) => {
      if (!v.pass && v.sound && (worst === null || v.sound.accuracy < verdicts[worst].sound!.accuracy)) worst = i;
    });
  }
  return { kind: 'graded', verdicts, score, worst, soundChecked: sound.ok };
}
