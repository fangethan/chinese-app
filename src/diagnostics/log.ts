import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * On-device diagnostics (UX & infrastructure review §2.6): a small rolling log of what dictation heard,
 * voice/recording failures, errors and crashes. Stays on the phone; leaves only via Share report.
 * Never stores recordings.
 */
export type DiagKind = 'speech' | 'voice' | 'error' | 'crash' | 'launch';
export interface DiagEvent { t: string; kind: DiagKind; data: Record<string, unknown> }

export const MAX_EVENTS = 300;
const KEY = 'diagnostics.log';

let pending: DiagEvent[] = [];
let queue: Promise<unknown> = Promise.resolve();
/** Clears waiting in the queue: writes ahead of them leave newer events for after the clear. */
let clearsQueued = 0;

export async function loadLog(): Promise<DiagEvent[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Write what's pending (one write at a time, so events are never lost to a race). */
export function flushLog(): Promise<void> {
  const run = queue.then(async () => {
    if (pending.length === 0 || clearsQueued > 0) return;
    const batch = pending;
    pending = [];
    const log = [...(await loadLog()), ...batch].slice(-MAX_EVENTS);
    await AsyncStorage.setItem(KEY, JSON.stringify(log));
  });
  queue = run.catch(() => {});
  return run;
}

/** Record an event. Never throws: diagnostics must not break the app. */
export function logEvent(kind: DiagKind, data: Record<string, unknown>): void {
  try {
    pending.push({ t: new Date().toISOString(), kind, data });
    void flushLog().catch(() => {});
  } catch { /* ignore */ }
}

/** Empty the log. Runs in the same queue as writes, so nothing written before it can come back. */
export function clearLog(): Promise<void> {
  pending = [];
  clearsQueued++;
  const run = queue.then(() => AsyncStorage.removeItem(KEY)).finally(() => { clearsQueued--; });
  queue = run.catch(() => {});
  return run;
}

export interface DiagSummary {
  speechChecks: number;
  /** Not passed, and dictation heard something other than what was expected. */
  mismatches: number;
  /** Sounds couldn't be checked (offline, dictation off…). */
  notChecked: number;
  /** Answer it your way: a reply that isn't on the list of natural answers yet. */
  notListed: number;
  /** Attempts answered with "try again", and how many of those were because the tone was unclear. */
  tryAgain: number;
  unclearTone: number;
  errors: number;
  crashes: number;
  recentMismatches: { t: string; lang?: unknown; expected: unknown; heard: unknown }[];
  recentProblems: DiagEvent[];
}

export function summarize(events: DiagEvent[]): DiagSummary {
  const speech = events.filter((e) => e.kind === 'speech');
  const plain = (v: unknown) => String(v ?? '').replace(/[\s\p{P}]/gu, '');
  // 鱼 heard as 于 is the same sound, and passed: only what could be a false fail is a mismatch.
  const mismatched = speech.filter((e) => e.data.ok && !['correct', 'not-listed'].includes(String(e.data.outcome))
    && typeof e.data.heard === 'string' && plain(e.data.heard) !== plain(e.data.expected));
  return {
    speechChecks: speech.length,
    mismatches: mismatched.length,
    notChecked: speech.filter((e) => e.data.ok === false).length,
    notListed: speech.filter((e) => e.data.outcome === 'not-listed').length,
    tryAgain: speech.filter((e) => e.data.outcome === 'retry').length,
    unclearTone: speech.filter((e) => e.data.retry === 'unsure').length,
    errors: events.filter((e) => e.kind === 'error' || e.kind === 'voice').length,
    crashes: events.filter((e) => e.kind === 'crash').length,
    recentMismatches: mismatched.slice(-30).reverse().map((e) => ({ t: e.t, lang: e.data.lang, expected: e.data.expected, heard: e.data.heard })),
    recentProblems: events.filter((e) => e.kind === 'error' || e.kind === 'voice' || e.kind === 'crash').slice(-20).reverse(),
  };
}

/** A plain-text report to share (words and error messages only). */
export function formatReport(events: DiagEvent[], info: Record<string, string>): string {
  const s = summarize(events);
  const lines = [
    'HoneyTalk diagnostics',
    ...Object.entries(info).map(([k, v]) => `${k}: ${v}`),
    '',
    `Speech checks: ${s.speechChecks} · dictation heard something else: ${s.mismatches} · sounds not checked: ${s.notChecked} · answers not on the list: ${s.notListed}`,
    `Try again: ${s.tryAgain} of ${s.speechChecks} (tone unclear: ${s.unclearTone})`,
    `Errors: ${s.errors} · crashes: ${s.crashes}`,
    '',
    'Dictation mismatches (expected → heard):',
    ...s.recentMismatches.map((m) => `  ${m.t.slice(0, 16)} ${m.lang ?? ''} ${m.expected} → heard ${m.heard}`),
    '',
    'Problems:',
    ...s.recentProblems.map((e) => `  ${e.t.slice(0, 16)} ${e.kind} ${JSON.stringify(e.data)}`),
  ];
  return lines.join('\n');
}
