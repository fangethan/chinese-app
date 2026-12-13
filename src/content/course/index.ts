import type { Language } from '../../types';
import type { PracticeItem } from '../types';
import { buildItems, getPracticeItem, type Raw } from '../practice';
import { expandAnswers, type AnswerPattern } from '../../lessons/openAnswer';
import type { CourseStage, CourseUnit, Story } from './types';
import mandarin0 from './mandarin-stage0.json';
import cantonese0 from './cantonese-stage0.json';
import mandarin1 from './mandarin-stage1.json';
import cantonese1 from './cantonese-stage1.json';
import mandarin2 from './mandarin-stage2.json';
import cantonese2 from './cantonese-stage2.json';
import mandarin3 from './mandarin-stage3.json';
import cantonese3 from './cantonese-stage3.json';
import mandarin4 from './mandarin-stage4.json';
import cantonese4 from './cantonese-stage4.json';
import mandarin5 from './mandarin-stage5.json';
import cantonese5 from './cantonese-stage5.json';
import mandarin6 from './mandarin-stage6.json';
import cantonese6 from './cantonese-stage6.json';
import mandarinScenarios from './mandarin-scenarios.json';
import cantoneseScenarios from './cantonese-scenarios.json';

export type { CourseStage, CourseUnit, DialogueLine, Story, StoryQuestion } from './types';

type RawLine = Raw & { speaker: 'them' | 'you'; open?: AnswerPattern[] };
type RawWord = Omit<Raw, 'id'>;
export type RawStage = {
  stage: number;
  title: string;
  test?: string[];
  /** Word lists for open-answer patterns, e.g. country → 美国, 英国… */
  slots?: Record<string, RawWord[]>;
  stories?: { id: string; title: string; english: string; sentences: Raw[]; questions: (Raw & { answers: AnswerPattern[] })[] }[];
  units: { id: string; title: string; goal: string; items: Raw[]; phrases?: Raw[]; placementTags?: string[]; dialogue?: RawLine[]; requires?: string[] }[];
};

export function buildStage(lang: Language, raw: RawStage): CourseStage {
  const slots = Object.fromEntries(Object.entries(raw.slots ?? {}).map(([k, ws]) =>
    [k, ws.map((w, i) => ({ ...w, id: `slot-${k}-${i}` }))]));
  return {
    lang,
    stage: raw.stage,
    title: raw.title,
    testLines: raw.test ?? [],
    stories: (raw.stories ?? []).map((st): Story => ({
      id: st.id,
      lang,
      stage: raw.stage,
      title: st.title,
      english: st.english,
      sentences: buildItems(lang, st.sentences),
      questions: st.questions.map((q) => {
        const [item] = buildItems(lang, [{ id: q.id, text: q.text, roman: q.roman, english: q.english, spoken: q.spoken }]);
        const answers = expandAnswers(lang, q.id, q.answers, slots);
        answers[0] = { ...answers[0], english: q.english };
        return { item, answers, example: answers[0] };
      }),
    })),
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
      requires: u.requires,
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
  mandarin: [buildStage('mandarin', mandarin0 as RawStage), buildStage('mandarin', mandarin1 as RawStage), buildStage('mandarin', mandarin2 as RawStage), buildStage('mandarin', mandarin3 as RawStage), buildStage('mandarin', mandarin4 as RawStage), buildStage('mandarin', mandarin5 as RawStage), buildStage('mandarin', mandarin6 as RawStage)],
  cantonese: [buildStage('cantonese', cantonese0 as RawStage), buildStage('cantonese', cantonese1 as RawStage), buildStage('cantonese', cantonese2 as RawStage), buildStage('cantonese', cantonese3 as RawStage), buildStage('cantonese', cantonese4 as RawStage), buildStage('cantonese', cantonese5 as RawStage), buildStage('cantonese', cantonese6 as RawStage)],
};

/** Scenarios (design 2026-12-14): longer role-plays on the Practice tab, built like a stage of conversation-only units. */
const SCENARIOS: Record<Language, CourseUnit[]> = {
  mandarin: buildStage('mandarin', mandarinScenarios as RawStage).units,
  cantonese: buildStage('cantonese', cantoneseScenarios as RawStage).units,
};

const UNITS = new Map<string, CourseUnit>(
  [...Object.values(STAGES).flat().flatMap((s) => s.units), ...Object.values(SCENARIOS).flat()].map((u) => [u.id, u] as const),
);
const ITEMS = new Map<string, PracticeItem>(
  [...UNITS.values()].flatMap((u) => [...u.items, ...u.phrases, ...u.dialogue.map((l) => l.item)].map((i) => [i.id, i] as const)),
);

const STORIES = new Map<string, Story>(
  Object.values(STAGES).flat().flatMap((s) => s.stories.map((st) => [st.id, st] as const)),
);

export const getStages = (lang: Language): CourseStage[] => STAGES[lang];
export const getScenarios = (lang: Language): CourseUnit[] => SCENARIOS[lang];
export const getStage = (lang: Language, stage: number): CourseStage | undefined => STAGES[lang].find((s) => s.stage === stage);
export const getUnit = (id: string): CourseUnit | undefined => UNITS.get(id);
export const getStory = (id: string): Story | undefined => STORIES.get(id);
/** A course item, or a free-practice item, by id. */
export const getCourseItem = (id: string): PracticeItem | undefined => ITEMS.get(id) ?? getPracticeItem(id);
