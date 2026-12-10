import { speechWorksOffline } from '../../modules/sheng-ocr';
import { installedVoices } from '../speech/voice';
import { cantoneseCode, translationInstalled } from '../lookup/translate';
import type { Language } from '../types';

/** What works with no internet (e.g. on a plane), per language. null = this iPhone/build can't tell. */
export interface LangReadiness {
  /** The installed voice's name, or null if none. */
  voice: string | null;
  /** Apple can check sounds on the phone (otherwise only tones are checked offline). */
  sounds: boolean | null;
  /** Whole-sentence translation is downloaded. */
  translation: boolean | null;
}

const SPEECH_LOCALE: Record<Language, string> = { mandarin: 'zh-CN', cantonese: 'zh-HK' };

/** The translation target Look it up uses for each language. */
export async function translationTarget(lang: Language): Promise<string> {
  return lang === 'mandarin' ? 'zh-Hans' : (await cantoneseCode()) ?? 'zh-Hant';
}

export async function offlineReadiness(): Promise<Record<Language, LangReadiness>> {
  const voices = await installedVoices().catch(() => ({ mandarin: null, cantonese: null }));
  const one = async (lang: Language): Promise<LangReadiness> => {
    let sounds: boolean | null = null;
    try { sounds = speechWorksOffline(SPEECH_LOCALE[lang]); } catch { sounds = null; }
    return {
      voice: voices[lang]?.name ?? null,
      sounds,
      translation: await translationInstalled('en', await translationTarget(lang)),
    };
  };
  return { mandarin: await one('mandarin'), cantonese: await one('cantonese') };
}
