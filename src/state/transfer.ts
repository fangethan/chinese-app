import AsyncStorage from '@react-native-async-storage/async-storage';

/** Moves progress between copies of HoneyTalk (iPhone app and web version) as text the person copies themselves. */
const APP = 'HoneyTalk progress';

/** Progress, reviews, weak spots, voice setup, lessons in progress, My words, language. Not the problem log. */
const MOVES = /^(progress|review|weakspots|profile|session)\.|^(mywords|ui\.language)$/;

const movable = async () => (await AsyncStorage.getAllKeys()).filter((k) => MOVES.test(k));

export async function exportProgress(): Promise<string> {
  return JSON.stringify({ app: APP, data: Object.fromEntries(await AsyncStorage.multiGet(await movable())) });
}

/** What the pasted text holds, or null if it isn't a complete HoneyTalk copy (nothing is changed then). */
function parse(text: string): [string, string][] | null {
  try {
    const { app, data } = JSON.parse(text) as { app?: unknown; data?: Record<string, unknown> };
    if (app !== APP || !data) return null;
    const entries = Object.entries(data).filter(([k]) => MOVES.test(k));
    for (const [k, v] of entries) {
      if (typeof v !== 'string') return null;
      if (k !== 'ui.language') JSON.parse(v);
    }
    return entries.length ? (entries as [string, string][]) : null;
  } catch {
    return null;
  }
}

/** Replaces this copy's progress with the pasted one. False if the text isn't one. */
export async function importProgress(text: string): Promise<boolean> {
  const entries = parse(text.trim());
  if (!entries) return false;
  const incoming = new Set(entries.map(([k]) => k));
  // Written before the old ones are cleared: a failure in between never leaves the phone with nothing.
  await AsyncStorage.multiSet(entries);
  await AsyncStorage.multiRemove((await movable()).filter((k) => !incoming.has(k)));
  return true;
}
