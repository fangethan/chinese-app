import AsyncStorage from '@react-native-async-storage/async-storage';

/** A word saved from Look it up (design §7h). Both languages kept so either can be practised later. */
export interface MyWord { simplified: string; traditional: string; pinyin: string; jyutping: string; english: string }

const KEY = 'mywords';

export async function loadMyWords(): Promise<MyWord[]> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return [];
  try { return JSON.parse(raw) as MyWord[]; } catch { return []; }
}

/** Saves run one after another, so two quick taps can't overwrite each other. */
let queue: Promise<unknown> = Promise.resolve();

/** Save or unsave; returns the new list. */
export function toggleMyWord(w: MyWord): Promise<MyWord[]> {
  const run = queue.then(async () => {
    const list = await loadMyWords();
    const i = list.findIndex((x) => x.simplified === w.simplified && x.pinyin === w.pinyin);
    const next = i >= 0 ? list.filter((_, j) => j !== i) : [w, ...list];
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    return next;
  });
  queue = run.catch(() => {});
  return run;
}
