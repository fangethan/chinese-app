import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Language } from '../types';
import { loadWeakSpots } from './store';

/** Weak-spot counts for `lang`, reloaded whenever the screen regains focus. */
export function useWeakSpots(lang: Language): Record<string, number> | null {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  useFocusEffect(useCallback(() => {
    let alive = true;
    loadWeakSpots(lang).then((c) => { if (alive) setCounts(c); });
    return () => { alive = false; };
  }, [lang]));
  return counts;
}
