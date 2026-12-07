import type { Evaluation, PitchFrame, Segment, SoundOutcome, SpeakerProfile, ToneResult } from '../types';
import type { PracticeItem } from '../content/types';
import { decodeWav } from '../audio/wav';
import { trackPitch } from '../pitch/yin';
import { segmentSyllables } from '../pitch/segment';
import { profileFromContour } from '../pitch/normalize';
import { classifyTone } from '../tones/classify';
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
  if (seg.ok) tones = seg.segments.map((s, i) => classifyTone(frames, s, item.lang, item.spoken[i].tone, profile));
  return { evaluation: evaluate(item.spoken, seg, tones, sound), frames, segments: seg.ok ? seg.segments : [] };
}
