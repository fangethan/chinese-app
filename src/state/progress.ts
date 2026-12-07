import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Language } from '../types';

/** What the learner has done in the course, per language (design §7g). */
export interface Progress {
  doneUnits: string[];
  /** Items set aside after too many misses; flagged for review. */
  struggling: string[];
  /** Items passed without a sound check. */
  tonesOnly: string[];
  tests: Record<number, { score: number; passed: boolean }>;
  /** Items missed in a stage test; flagged for review. */
  flagged: string[];
  /** Units skipped by the placement check. */
  fastTracked: string[];
}

const key = (lang: Language) => `progress.${lang}`;
const empty = (): Progress => ({ doneUnits: [], struggling: [], tonesOnly: [], tests: {}, flagged: [], fastTracked: [] });
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];

export async function loadProgress(lang: Language): Promise<Progress> {
  const raw = await AsyncStorage.getItem(key(lang));
  if (!raw) return empty();
  try { return { ...empty(), ...(JSON.parse(raw) as Partial<Progress>) }; } catch { return empty(); }
}

async function save(lang: Language, p: Progress): Promise<void> {
  await AsyncStorage.setItem(key(lang), JSON.stringify(p));
}

export async function markUnitDone(
  lang: Language, unitId: string, summary: { done: string[]; struggling: string[]; tonesOnly: string[] },
): Promise<void> {
  const p = await loadProgress(lang);
  await save(lang, {
    ...p,
    doneUnits: union(p.doneUnits, [unitId]),
    struggling: union(p.struggling, summary.struggling),
    tonesOnly: union(p.tonesOnly, summary.tonesOnly),
  });
}
