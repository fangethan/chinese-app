import type { Language } from '../../types';
import type { PracticeItem } from '../types';

export interface CourseUnit {
  id: string;
  lang: Language;
  stage: number;
  /** Position in its stage, from 0. */
  index: number;
  title: string;
  goal: string;
  items: PracticeItem[];
  /** Short phrases for Shadow it. */
  phrases: PracticeItem[];
  /** Cantonese placement: the sounds this unit teaches (fast-tracked when all are already right). */
  placementTags?: string[];
  /** Use it: a short conversation; the learner says the "you" lines (Stage 1+). */
  dialogue: DialogueLine[];
  /** Scenarios only: the lessons that open it. */
  requires?: string[];
}

export interface DialogueLine {
  speaker: 'them' | 'you';
  /** The line; for an open line, the example answer. */
  item: PracticeItem;
  /** Answer it your way (§7k): every accepted answer. Absent on guided lines. */
  answers?: PracticeItem[];
}

export interface CourseStage {
  lang: Language;
  stage: number;
  title: string;
  units: CourseUnit[];
  /** Dialogue "you" lines said aloud at the end of the stage test (e.g. introduce yourself). */
  testLines: string[];
  /** Storytime (§7l): listen, then answer questions aloud. */
  stories: Story[];
}

export interface StoryQuestion {
  /** The question, spoken by the voice. */
  item: PracticeItem;
  /** Correct answers (short and full forms). */
  answers: PracticeItem[];
  /** The first answer, with the question's English as its prompt. */
  example: PracticeItem;
}

export interface Story {
  id: string;
  lang: Language;
  stage: number;
  title: string;
  english: string;
  sentences: PracticeItem[];
  questions: StoryQuestion[];
}
