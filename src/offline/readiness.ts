import { installedVoices } from '../speech/voice';
import { cantoneseCode, translationInstalled } from '../lookup/translate';
import { wordCheckOffline } from './wordCheck';
import type { Language } from '../types';

/** What works with no internet (e.g. on a plane), per language. null = this iPhone/build can't tell. */
export interface LangReadiness {
  /** The installed voice's name, or null if none. */
  voice: string | null;
  /** Sounds can be checked on the phone (otherwise only tones are checked offline). */
  sounds: boolean | null;
  /** Whole-sentence translation is downloaded. */
  translation: boolean | null;
}

/** The translation target Look it up uses for each language. */
export async function translationTarget(lang: Language): Promise<string> {
  return lang === 'mandarin' ? 'zh-Hans' : (await cantoneseCode()) ?? 'zh-Hant';
}

export async function offlineReadiness(): Promise<Record<Language, LangReadiness>> {
  const voices = await installedVoices().catch(() => ({ mandarin: null, cantonese: null }));
  const one = async (lang: Language): Promise<LangReadiness> => {
    return {
      voice: voices[lang]?.name ?? null,
      sounds: await wordCheckOffline(lang).catch(() => null),
      translation: await translationInstalled('en', await translationTarget(lang)),
    };
  };
  return { mandarin: await one('mandarin'), cantonese: await one('cantonese') };
}
