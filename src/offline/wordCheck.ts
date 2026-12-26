import { speechWorksOffline } from '../../modules/sheng-ocr';
import type { Language } from '../types';

const SPEECH_LOCALE: Record<Language, string> = { mandarin: 'zh-CN', cantonese: 'zh-HK' };

/** Whether sounds can be checked with no internet; null on builds that can't tell. */
export const wordCheckOffline = async (lang: Language): Promise<boolean | null> => speechWorksOffline(SPEECH_LOCALE[lang]);

/** Downloads the word check. Only the web version has one of its own; on the iPhone app it's Apple's. */
export const downloadWordCheck: ((onProgress: (percent: number) => void) => Promise<void>) | null = null;
