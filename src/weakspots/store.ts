import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Language } from '../types';
import { keyOf, type AttemptConfusions } from './confusions';

/** A weak spot shows on the home screen at this count (design §7i). */
export const WEAK_SPOT_THRESHOLD = 2;
const FADE = 0.5;

const storageKey = (lang: Language) => `weakspots.${lang}`;

export async function loadWeakSpots(lang: Language): Promise<Record<string, number>> {
  const raw = await AsyncStorage.getItem(storageKey(lang));
  if (!raw) return {};
  try { return JSON.parse(raw) as Record<string, number>; } catch { return {}; }
}

/** Each confusion +1 (once per attempt); each correct target fades its confusions by 0.5, floor 0. */
export async function recordAttempt(lang: Language, a: AttemptConfusions): Promise<void> {
  if (a.mistakes.length === 0 && a.correctTargets.length === 0) return;
  const counts = await loadWeakSpots(lang);
  for (const key of new Set(a.mistakes.map(keyOf))) counts[key] = (counts[key] ?? 0) + 1;
  for (const target of new Set(a.correctTargets)) {
    for (const key of Object.keys(counts)) {
      if (key.startsWith(`${target}>`)) {
        const n = counts[key] - FADE;
        if (n <= 0) delete counts[key]; else counts[key] = n;
      }
    }
  }
  await AsyncStorage.setItem(storageKey(lang), JSON.stringify(counts));
}

/** Weak spots at or above the threshold, highest first. */
export function topWeakSpots(counts: Record<string, number>, n: number): string[] {
  return Object.entries(counts)
    .filter(([, c]) => c >= WEAK_SPOT_THRESHOLD)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}
