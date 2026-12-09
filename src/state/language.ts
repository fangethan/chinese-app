import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Language } from '../types';

const KEY = 'ui.language';

/** Remembered Mandarin/Cantonese choice, re-read whenever the screen comes into focus (tabs share it). */
export function useLanguage(): [Language, (l: Language) => void] {
  const [lang, setLang] = useState<Language>('mandarin');
  useFocusEffect(useCallback(() => {
    let alive = true;
    AsyncStorage.getItem(KEY).then((v) => { if (alive && (v === 'mandarin' || v === 'cantonese')) setLang(v); }).catch(() => {});
    return () => { alive = false; };
  }, []));
  const set = (l: Language) => { setLang(l); AsyncStorage.setItem(KEY, l); };
  return [lang, set];
}
