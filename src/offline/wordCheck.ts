import { speechWorksOffline } from '../../modules/sheng-ocr';
import type { Language } from '../types';

const SPEECH_LOCALE: Record<Language, string> = { mandarin: 'zh-CN', cantonese: 'zh-HK' };

/** Whether sounds can be checked with no internet; null on builds that can't tell. */
export const wordCheckOffline = async (lang: Language): Promise<boolean | null> => speechWorksOffline(SPEECH_LOCALE[lang]);

/** Only the web version has a word check of its own to download; on the iPhone app it's Apple's. */
export async function downloadWordCheck(_onProgress: (percent: number) => void): Promise<void> {
  throw new Error('The iPhone app uses Apple’s speech recognition');
}
