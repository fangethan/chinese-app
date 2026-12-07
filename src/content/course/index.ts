import type { Language } from '../../types';
import type { PracticeItem } from '../types';
import { buildItems, getPracticeItem, type Raw } from '../practice';
import type { CourseStage, CourseUnit } from './types';
import mandarin0 from './mandarin-stage0.json';
import cantonese0 from './cantonese-stage0.json';

export type { CourseStage, CourseUnit } from './types';

type RawStage = {
  stage: number;
  title: string;
  units: { id: string; title: string; goal: string; items: Raw[]; phrases?: Raw[]; placementTags?: string[] }[];
};

function buildStage(lang: Language, raw: RawStage): CourseStage {
  return {
    lang,
    stage: raw.stage,
    title: raw.title,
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
    })),
  };
}

const STAGES: Record<Language, CourseStage[]> = {
  mandarin: [buildStage('mandarin', mandarin0 as RawStage)],
  cantonese: [buildStage('cantonese', cantonese0 as RawStage)],
};

const UNITS = new Map<string, CourseUnit>(
  (Object.values(STAGES).flat()).flatMap((s) => s.units.map((u) => [u.id, u] as const)),
);
const ITEMS = new Map<string, PracticeItem>(
  [...UNITS.values()].flatMap((u) => [...u.items, ...u.phrases].map((i) => [i.id, i] as const)),
);

export const getStages = (lang: Language): CourseStage[] => STAGES[lang];
export const getStage = (lang: Language, stage: number): CourseStage | undefined => STAGES[lang].find((s) => s.stage === stage);
export const getUnit = (id: string): CourseUnit | undefined => UNITS.get(id);
/** A course item, or a free-practice item, by id. */
export const getCourseItem = (id: string): PracticeItem | undefined => ITEMS.get(id) ?? getPracticeItem(id);
