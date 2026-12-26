import { passes } from '../feedback/evaluate';
import { File, Paths } from 'expo-file-system';
import { analyzeAttempt as realAnalyze } from '../feedback/analyze';
import { checkSounds as realCheck } from '../speech/recognize';
import { getCourseItem } from '../content/course';
import type { StrictnessEntry } from './strictnessCapture';

export type StrictnessOutcome = 'ok' | 'slipped-through' | 'wrongly-failed' | 'not-judged';
export interface StrictnessReport { entry: StrictnessEntry; outcome: StrictnessOutcome; heard?: string; detail: string }

export interface StrictnessDeps {
  readWav: (file: string) => Promise<Uint8Array>;
  wavUri: (file: string) => string;
  checkSounds: typeof realCheck;
  analyzeAttempt: typeof realAnalyze;
}

const dirUri = () => `${Paths.document.uri.replace(/\/$/, '')}/strictness`;
export const defaultDeps: StrictnessDeps = {
  readWav: (f) => new File(`${dirUri()}/${f}`).bytes(),
  wavUri: (f) => `${dirUri()}/${f}`,
  checkSounds: realCheck,
  analyzeAttempt: realAnalyze,
};

/** Offline, only tone mistakes can be judged (the note says which kind of mistake it was). */
const isToneMistake = (note: string) => /tone|said \S+\d/i.test(note);

/**
 * Replays saved recordings through the real pipeline (Apple recognition + tone check),
 * one at a time. Every mistake must fail; every careful attempt must pass.
 */
export async function runStrictness(entries: StrictnessEntry[], deps: StrictnessDeps = defaultDeps): Promise<StrictnessReport[]> {
  const out: StrictnessReport[] = [];
  for (const entry of entries) {
    const item = getCourseItem(entry.itemId);
    if (!item) { out.push({ entry, outcome: 'wrongly-failed', detail: `unknown item ${entry.itemId}` }); continue; }
    const sound = await deps.checkSounds(deps.wavUri(entry.file), item.text, item.lang);
    const wav = await deps.readWav(entry.file);
    const ev = deps.analyzeAttempt(wav, item, entry.profile ?? null, sound).evaluation;
    const heard = sound.ok ? sound.heard : undefined;
    const passed = ev.kind === 'graded' && passes(ev);
    const checked = ev.kind === 'graded' && ev.soundChecked;
    let outcome: StrictnessOutcome;
    if (entry.expect === 'pass') outcome = passed ? 'ok' : 'wrongly-failed';
    else if (!checked && !isToneMistake(entry.note)) outcome = 'not-judged';
    else outcome = passed ? 'slipped-through' : 'ok';
    const detail = ev.kind === 'retry' ? `try again (${ev.reason})`
      : `${passed ? 'passed' : 'failed'}${checked ? '' : ', tones only'}`;
    out.push({ entry, outcome, heard, detail });
  }
  return out;
}
