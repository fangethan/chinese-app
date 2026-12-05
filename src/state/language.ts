import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { Language } from '../types';

const KEY = 'ui.language';

/** Remembered Mandarin/Cantonese choice. */
export function useLanguage(): [Language, (l: Language) => void] {
  const [lang, setLang] = useState<Language>('mandarin');
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { if (v === 'mandarin' || v === 'cantonese') setLang(v); });
  }, []);
  const set = (l: Language) => { setLang(l); AsyncStorage.setItem(KEY, l); };
  return [lang, set];
}
