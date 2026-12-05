import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Language } from '../types';
import { loadProfile } from './calibration';

/** Whether the user has calibrated their voice for `lang`; re-checked when the screen regains focus. */
export function useIsCalibrated(lang: Language): boolean {
  const [calibrated, setCalibrated] = useState(true);
  useFocusEffect(useCallback(() => {
    let alive = true;
    loadProfile(lang).then((p) => { if (alive) setCalibrated(!!p); });
    return () => { alive = false; };
  }, [lang]));
  return calibrated;
}
