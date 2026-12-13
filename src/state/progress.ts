import { useCallback, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import type { Language } from '../types';
import type { CourseStage, CourseUnit } from '../content/course';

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
  /** Finished stories (§7l), best score. */
  stories: Record<string, { score: number }>;
}

const key = (lang: Language) => `progress.${lang}`;
const empty = (): Progress => ({ doneUnits: [], struggling: [], tonesOnly: [], tests: {}, flagged: [], fastTracked: [], stories: {} });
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

export const isUnitDone = (p: Progress, unitId: string): boolean =>
  p.doneUnits.includes(unitId) || p.fastTracked.includes(unitId);

/** Stages 0 (just the tones) and 1 are always open; later stages open at ≥ 80% on the previous stage's test. */
export const isStageUnlocked = (p: Progress, stage: number): boolean =>
  stage <= 1 || !!p.tests[stage - 1]?.passed;

/** Units open in order, once their stage is open. */
export function isUnitUnlocked(p: Progress, stage: CourseStage, unit: CourseUnit): boolean {
  if (!isStageUnlocked(p, stage.stage)) return false;
  if (unit.index === 0) return true;
  const prev = stage.units[unit.index - 1];
  return !!prev && isUnitDone(p, prev.id);
}

export const isStageTestUnlocked = (p: Progress, stage: CourseStage): boolean =>
  stage.units.length > 0 && stage.units.every((u) => isUnitDone(p, u.id));

export const PASS_MARK = 80;

/** Save a stage test result. A pass is kept even if a later retake scores lower. */
export async function recordStageTest(lang: Language, stage: number, score: number, failedItemIds: string[]): Promise<void> {
  const p = await loadProgress(lang);
  const prev = p.tests[stage];
  const passed = score >= PASS_MARK || !!prev?.passed;
  const best = Math.max(score, prev?.score ?? 0);
  await save(lang, { ...p, tests: { ...p.tests, [stage]: { score: best, passed } }, flagged: union(p.flagged, failedItemIds) });
}

/** Mark units as done because the placement check showed the learner already knows them. */
export async function fastTrackUnits(lang: Language, unitIds: string[]): Promise<void> {
  const p = await loadProgress(lang);
  await save(lang, { ...p, fastTracked: union(p.fastTracked, unitIds) });
}

/** Save a finished story, keeping the best score. */
export async function recordStory(lang: Language, storyId: string, score: number): Promise<void> {
  const p = await loadProgress(lang);
  const best = Math.max(score, p.stories[storyId]?.score ?? 0);
  await save(lang, { ...p, stories: { ...p.stories, [storyId]: { score: best } } });
}

/** Progress for `lang`, reloaded whenever the screen regains focus. Null while loading. */
export function useProgress(lang: Language): Progress | null {
  const [progress, setProgress] = useState<Progress | null>(null);
  useFocusEffect(useCallback(() => {
    let alive = true;
    loadProgress(lang).then((p) => { if (alive) setProgress(p); });
    return () => { alive = false; };
  }, [lang]));
  return progress;
}
