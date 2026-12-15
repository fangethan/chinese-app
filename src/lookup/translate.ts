import { Platform } from 'react-native';
import {
  onGetLanguageAvailability, onGetSupportedLanguages, onPrepareTranslation, onTranslateTask,
} from 'expo-translate-text';
import { logEvent } from '../diagnostics/log';

/** Apple Translation language codes used by Look it up. */
export type TranslationLang = 'en' | 'zh-Hans' | 'zh-Hant' | string;
export type TranslateResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'unsupported-ios' | 'needs-download' | 'unavailable' | 'error' };

/** Apple's on-device translator needs iOS 18 or later. */
const supportedIOS = () => Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 18;

/**
 * Translate on the device with Apple's translator (free, offline once the language is downloaded).
 * Never triggers a download by itself: 'needs-download' lets the page offer a button.
 */
export async function translate(text: string, from: TranslationLang, to: TranslationLang): Promise<TranslateResult> {
  if (!supportedIOS()) return { ok: false, reason: 'unsupported-ios' };
  try {
    const status = await onGetLanguageAvailability({ sourceLangCode: from, targetLangCode: to });
    if (status === 'unsupported') return { ok: false, reason: 'unavailable' };
    if (status === 'supported') return { ok: false, reason: 'needs-download' };
    const r = await onTranslateTask({ input: text, sourceLangCode: from, targetLangCode: to });
    const out = Array.isArray(r.translatedTexts) ? r.translatedTexts.join('') : String(r.translatedTexts);
    return { ok: true, text: out };
  } catch (e) {
    logEvent('error', { where: 'translate', from, to, message: e instanceof Error ? e.message : String(e) });
    return { ok: false, reason: 'error' };
  }
}

/** Ask iOS to download the language pair (it shows its own prompt). True when ready. */
export async function prepareTranslation(from: TranslationLang, to: TranslationLang): Promise<boolean> {
  try {
    const r = await onPrepareTranslation({ sourceLangCode: from, targetLangCode: to });
    return r.status === 'prepared';
  } catch {
    return false;
  }
}

/** Downloads several language pairs, one iOS prompt after another; true only if every one worked. */
export async function prepareTranslations(pairs: [TranslationLang, TranslationLang][]): Promise<boolean> {
  let ok = true;
  for (const [from, to] of pairs) ok = (await prepareTranslation(from, to)) && ok;
  return ok;
}

/** Apple's code for Cantonese if this iPhone's translator offers it (iOS 27+), else null. */
export async function cantoneseCode(): Promise<string | null> {
  if (!supportedIOS()) return null;
  try {
    const langs = await onGetSupportedLanguages();
    return langs.find((l) => /^yue/i.test(l)) ?? null;
  } catch {
    return null;
  }
}

/** Whether this language pair is downloaded for offline translation; null where iOS can't translate. */
export async function translationInstalled(from: TranslationLang, to: TranslationLang): Promise<boolean | null> {
  if (!supportedIOS()) return null;
  try {
    const status = await onGetLanguageAvailability({ sourceLangCode: from, targetLangCode: to });
    return status === 'unsupported' ? null : status === 'installed';
  } catch {
    return null;
  }
}
