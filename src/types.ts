export type Language = 'mandarin' | 'cantonese';
/** Mandarin: 1–4, 5 = neutral. Cantonese: 1–6. */
export type Tone = 1 | 2 | 3 | 4 | 5 | 6;
/** base = romanisation without tone, e.g. 'ma', 'si'. */
export interface Syllable { char: string; base: string; tone: Tone }
/** t in seconds; hz null = unvoiced. */
export interface PitchFrame { t: number; hz: number | null }
/** seconds */
export interface Segment { start: number; end: number }
/** calibrated = set from the user's high/low calibration; otherwise estimated from the clip. */
export interface SpeakerProfile { centerHz: number; stPerChao: number; calibrated?: boolean }
export interface ToneResult {
  expected: Tone;
  detected: Tone | null;
  confidence: number;
  status: 'correct' | 'wrong' | 'unsure';
  /** 10 points, semitones relative to speaker centre */
  contour: number[];
  target: number[];
}
export interface SoundResult {
  accuracy: number;
  errorType: 'None' | 'Mispronunciation' | 'Omission' | 'Insertion';
  start?: number;
  end?: number;
}
export type SoundOutcome =
  /** `heard` is set when sounds were checked by matching a transcript (no per-syllable score). */
  | { ok: true; perSyllable: SoundResult[]; heard?: string }
  | { ok: false; reason: 'offline' | 'not-allowed' | 'no-key' | 'auth' | 'quota' | 'unsupported' | 'error' };
export interface SyllableVerdict { syllable: Syllable; tone: ToneResult; sound: SoundResult | null; pass: boolean }
export type Evaluation =
  | { kind: 'graded'; verdicts: SyllableVerdict[]; score: number; worst: number | null; soundChecked: boolean }
  | { kind: 'retry'; reason: 'silence' | 'mismatch' | 'unsure' };
