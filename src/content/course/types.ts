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
}

export interface CourseStage {
  lang: Language;
  stage: number;
  title: string;
  units: CourseUnit[];
}
