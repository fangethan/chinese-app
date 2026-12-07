import type { PitchFrame, Segment } from '../types';

export type SegmentResult = { ok: true; segments: Segment[] } | { ok: false; reason: 'silence' | 'mismatch' };

const GAP_S = 0.03;
const MIN_RUN_S = 0.06;
const MIN_VOICED_S = 0.15;
const MAX_ADJUST = 2;

/** Frame-index runs of voicing; short unvoiced gaps are bridged. */
function voicedRuns(frames: PitchFrame[], hop: number): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  let lastVoiced = -1;
  frames.forEach((f, i) => {
    if (f.hz === null) return;
    if (start >= 0 && (i - lastVoiced - 1) * hop >= GAP_S - 1e-9) {
      runs.push([start, lastVoiced]);
      start = -1;
    }
    if (start < 0) start = i;
    lastVoiced = i;
  });
  if (start >= 0) runs.push([start, lastVoiced]);
  return runs.filter(([a, b]) => (b - a + 1) * hop >= MIN_RUN_S - 1e-9);
}

/** Split a run at the biggest pitch jump in its middle half (syllable boundaries often jump in pitch). */
function splitRun(frames: PitchFrame[], [a, b]: [number, number]): [[number, number], [number, number]] {
  const len = b - a + 1;
  const lo = a + Math.floor(len / 4);
  const hi = b - Math.floor(len / 4);
  let at = a + Math.floor(len / 2);
  let jump = 0;
  for (let i = Math.max(lo, a + 1); i <= hi; i++) {
    const p = frames[i - 1].hz, q = frames[i].hz;
    if (p !== null && q !== null && Math.abs(Math.log(q / p)) > jump) { jump = Math.abs(Math.log(q / p)); at = i; }
  }
  return [[a, at - 1], [at, b]];
}

/**
 * Split a recording's pitch frames into exactly `expectedCount` syllable segments.
 * Uses `hint` (e.g. recognizer timestamps) when it has the right length.
 */
export function segmentSyllables(frames: PitchFrame[], expectedCount: number, hint?: Segment[]): SegmentResult {
  const hop = frames.length > 1 ? frames[1].t - frames[0].t : 0.01;
  const voicedTotal = frames.filter((f) => f.hz !== null).length * hop;
  if (voicedTotal < MIN_VOICED_S - 1e-9) return { ok: false, reason: 'silence' };
  if (hint && hint.length === expectedCount) return { ok: true, segments: hint };

  let runs = voicedRuns(frames, hop);
  if (runs.length === 0) return { ok: false, reason: 'silence' };
  if (Math.abs(runs.length - expectedCount) > MAX_ADJUST) return { ok: false, reason: 'mismatch' };

  while (runs.length < expectedCount) {
    let longest = 0;
    runs.forEach((r, i) => { if (r[1] - r[0] > runs[longest][1] - runs[longest][0]) longest = i; });
    runs = [...runs.slice(0, longest), ...splitRun(frames, runs[longest]), ...runs.slice(longest + 1)];
  }
  while (runs.length > expectedCount) {
    let closest = 0;
    for (let i = 1; i < runs.length - 1; i++) {
      if (runs[i + 1][0] - runs[i][1] < runs[closest + 1][0] - runs[closest][1]) closest = i;
    }
    runs = [...runs.slice(0, closest), [runs[closest][0], runs[closest + 1][1]], ...runs.slice(closest + 2)];
  }
  if (runs.some(([a, b]) => (b - a + 1) * hop < MIN_RUN_S - 1e-9)) return { ok: false, reason: 'mismatch' };

  return {
    ok: true,
    segments: runs.map(([a, b]) => ({ start: frames[a].t - hop / 2, end: frames[b].t + hop / 2 })),
  };
}
