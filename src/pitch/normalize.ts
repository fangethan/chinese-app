import type { PitchFrame, SpeakerProfile } from '../types';

export const DEFAULT_ST_PER_CHAO = 2.5;

export function toSemitones(hz: number, profile: SpeakerProfile): number {
  return 12 * Math.log2(hz / profile.centerHz);
}

export function medianHz(frames: PitchFrame[]): number | null {
  const v = frames.filter((f) => f.hz !== null).map((f) => f.hz as number).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : null;
}

/** Uncalibrated estimate: centre on the clip's own median pitch. */
export function profileFromContour(frames: PitchFrame[]): SpeakerProfile {
  return { centerHz: medianHz(frames) ?? 200, stPerChao: DEFAULT_ST_PER_CHAO, calibrated: false };
}

/** From the user's comfortable high (Chao 5) and low (Chao 1) pitches. */
export function profileFromCalibration(highHz: number, lowHz: number): SpeakerProfile {
  return { centerHz: Math.sqrt(highHz * lowHz), stPerChao: (12 * Math.log2(highHz / lowHz)) / 4, calibrated: true };
}
