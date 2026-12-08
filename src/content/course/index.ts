import type { Language } from '../../types';
import type { PracticeItem } from '../types';
import { buildItems, getPracticeItem, type Raw } from '../practice';
import { expandAnswers, type AnswerPattern } from '../../lessons/openAnswer';
import type { CourseStage, CourseUnit } from './types';
import mandarin0 from './mandarin-stage0.json';
import cantonese0 from './cantonese-stage0.json';
import mandarin1 from './mandarin-stage1.json';
import cantonese1 from './cantonese-stage1.json';

export type { CourseStage, CourseUnit, DialogueLine } from './types';

type RawLine = Raw & { speaker: 'them' | 'you'; open?: AnswerPattern[] };
type RawWord = Omit<Raw, 'id'>;
export type RawStage = {
  stage: number;
  title: string;
  test?: string[];
  /** Word lists for open-answer patterns, e.g. country → 美国, 英国… */
  slots?: Record<string, RawWord[]>;
  units: { id: string; title: string; goal: string; items: Raw[]; phrases?: Raw[]; placementTags?: string[]; dialogue?: RawLine[] }[];
};

export function buildStage(lang: Language, raw: RawStage): CourseStage {
  const slots = Object.fromEntries(Object.entries(raw.slots ?? {}).map(([k, ws]) =>
    [k, ws.map((w, i) => ({ ...w, id: `slot-${k}-${i}` }))]));
  return {
    lang,
    stage: raw.stage,
    title: raw.title,
    testLines: raw.test ?? [],
    units: raw.units.map((u, index) => ({
      id: u.id,
      lang,
      stage: raw.stage,
      index,
      title: u.title,
      goal: u.goal,
      items: buildItems(lang, u.items),
      phrases: buildItems(lang, u.phrases ?? []),
      placementTags: u.placementTags,
      dialogue: (u.dialogue ?? []).map((l) => {
        const [item] = buildItems(lang, [{ id: l.id, text: l.text, roman: l.roman, english: l.english, spoken: l.spoken }]);
        return l.open
          ? { speaker: l.speaker, item, answers: expandAnswers(lang, l.id, l.open, slots) }
          : { speaker: l.speaker, item };
      }),
    })),
  };
}

const STAGES: Record<Language, CourseStage[]> = {
  mandarin: [buildStage('mandarin', mandarin0 as RawStage), buildStage('mandarin', mandarin1 as RawStage)],
  cantonese: [buildStage('cantonese', cantonese0 as RawStage), buildStage('cantonese', cantonese1 as RawStage)],
};

const UNITS = new Map<string, CourseUnit>(
  (Object.values(STAGES).flat()).flatMap((s) => s.units.map((u) => [u.id, u] as const)),
);
const ITEMS = new Map<string, PracticeItem>(
  [...UNITS.values()].flatMap((u) => [...u.items, ...u.phrases, ...u.dialogue.map((l) => l.item)].map((i) => [i.id, i] as const)),
);

export const getStages = (lang: Language): CourseStage[] => STAGES[lang];
export const getStage = (lang: Language, stage: number): CourseStage | undefined => STAGES[lang].find((s) => s.stage === stage);
export const getUnit = (id: string): CourseUnit | undefined => UNITS.get(id);
/** A course item, or a free-practice item, by id. */
export const getCourseItem = (id: string): PracticeItem | undefined => ITEMS.get(id) ?? getPracticeItem(id);
