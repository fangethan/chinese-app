import type { Evaluation, SoundOutcome, Syllable, SyllableVerdict, ToneResult } from '../types';
import type { SegmentResult } from '../pitch/segment';

export const SOUND_PASS = 60;

/** Merge tone and sound results into per-syllable verdicts. "Unsure" is never graded. */
export function evaluate(
  syllables: Syllable[], seg: SegmentResult, tones: ToneResult[] | null, sound: SoundOutcome,
): Evaluation {
  if (!seg.ok) return { kind: 'retry', reason: seg.reason };
  if (!tones || tones.length !== syllables.length || tones.some((t) => t.status === 'unsure')) {
    return { kind: 'retry', reason: 'unsure' };
  }
  const verdicts: SyllableVerdict[] = syllables.map((syllable, i) => {
    const tone = tones[i];
    const s = sound.ok ? sound.perSyllable[i] ?? null : null;
    const soundOk = !s || (s.accuracy >= SOUND_PASS && s.errorType === 'None');
    return { syllable, tone, sound: s, pass: tone.status === 'correct' && soundOk };
  });
  const points = verdicts.map((v) => {
    const t = v.tone.status === 'correct' ? 50 : 0;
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
  return { kind: 'graded', verdicts, score, worst };
}
