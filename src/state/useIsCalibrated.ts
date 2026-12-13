import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Language } from '../types';
import { loadProfile } from './calibration';

/**
 * Whether the user has calibrated their voice for `lang` (null until known, so nothing flashes);
 * re-checked when the screen regains focus, e.g. after calibrating.
 */
export function useIsCalibrated(lang: Language): boolean | null {
  const [calibrated, setCalibrated] = useState<boolean | null>(null);
  useFocusEffect(useCallback(() => {
    let alive = true;
    loadProfile(lang).then((p) => { if (alive) setCalibrated(!!p); });
    return () => { alive = false; };
  }, [lang]));
  return calibrated;
}
