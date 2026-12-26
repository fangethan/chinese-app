import { getScenarios, getStages } from '../content/course';
import type { Language } from '../types';
import { EVERYDAY_MEANINGS } from './coreWords';

const words: Partial<Record<Language, Map<string, string>>> = {};

/** What the lessons teach, and the little words in between, with their meanings: Mandarin in simplified characters, Cantonese in traditional. */
export const taught = (lang: Language) => (words[lang] ??= new Map([
  ...[...getStages(lang).flatMap((s) => s.units), ...getScenarios(lang)].flatMap((u) => u.items).map((i): [string, string] => [i.text, i.english]),
  ...Object.entries(EVERYDAY_MEANINGS[lang]),
]));
