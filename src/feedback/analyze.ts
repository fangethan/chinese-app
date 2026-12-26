import type { Evaluation, PitchFrame, Segment, SoundOutcome, SpeakerProfile, ToneResult } from '../types';
import type { PracticeItem } from '../content/types';
import { decodeWav } from '../audio/wav';
import { trackPitch } from '../pitch/yin';
import { segmentSyllables } from '../pitch/segment';
import { profileFromContour } from '../pitch/normalize';
import { classifyTone, classifyTones } from '../tones/classify';
import { evaluate } from './evaluate';

export interface AttemptAnalysis { evaluation: Evaluation; frames: PitchFrame[]; segments: Segment[] }

/** Recording bytes + (optional) sound-check result -> graded evaluation. Pure; runs offline. */
export function analyzeAttempt(
  wav: Uint8Array, item: PracticeItem, calibrated: SpeakerProfile | null,
  sound: SoundOutcome & { timestamps?: Segment[] },
): AttemptAnalysis {
  const { samples, sampleRate } = decodeWav(wav);
  const frames = trackPitch(samples, sampleRate);
  const seg = segmentSyllables(frames, item.spoken.length, sound.ok ? sound.timestamps : undefined);
  const profile = calibrated ?? profileFromContour(frames);
  let tones: ToneResult[] | null = null;
  if (seg.ok) {
    tones = classifyTones(frames, seg.segments, item.lang, item.spoken.map((s) => s.tone), profile);
    // Three or more 3rd tones in a row are said two ways (我很好: wó hén hǎo or wǒ hén hǎo). All but the last two may stay low.
    const raised = (i: number) => item.syllables[i]?.tone === 3 && item.spoken[i].tone === 2;
    tones = tones.map((t, i) => {
      if (t.status === 'correct' || !raised(i) || !raised(i + 1)) return t;
      const low = classifyTone(frames, seg.segments[i], item.lang, 3, profile);
      return low.status === 'correct' ? low : t;
    });
  }
  return { evaluation: evaluate(item.spoken, seg, tones, sound), frames, segments: seg.ok ? seg.segments : [] };
}
