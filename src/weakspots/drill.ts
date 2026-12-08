import { getStages, type CourseUnit } from '../content/course';
import type { PracticeItem } from '../content/types';
import { isUnitDone, isUnitUnlocked, type Progress } from '../state/progress';
import type { Language } from '../types';
import { describeWeakSpot, splitSyllable } from './confusions';

const MAX_ITEMS = 6;
const MIN_ITEMS = 3;

/** Does this item contain the sound a weak-spot key is about (tone, initial or final)? */
function contains(item: PracticeItem, key: string): boolean {
  const m = /^(tone|initial|final):(.*)>/.exec(key);
  if (!m) return false;
  const [, kind, want] = m;
  return item.spoken.some((s) => {
    if (kind === 'tone') return String(s.tone) === want;
    const parts = splitSyllable(item.lang, s.base);
    return (kind === 'initial' ? parts.initial : parts.final) === want;
  });
}

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * A short drill on the learner's weak spots (design §7i): course words containing them,
 * from units already reached first. Null when fewer than 3 words fit.
 */
export function buildWeakSpotUnit(lang: Language, keys: string[], progress: Progress, rand: () => number = Math.random): CourseUnit | null {
  const reached: PracticeItem[] = [];
  const later: PracticeItem[] = [];
  for (const stage of getStages(lang)) {
    for (const u of stage.units) {
      const pool = isUnitDone(progress, u.id) || isUnitUnlocked(progress, stage, u) ? reached : later;
      pool.push(...u.items.filter((it) => keys.some((k) => contains(it, k))));
    }
  }
  const seen = new Set<string>();
  const picked = [...shuffle(reached, rand), ...shuffle(later, rand)]
    .filter((it) => (seen.has(it.text) ? false : (seen.add(it.text), true)))
    .slice(0, MAX_ITEMS);
  if (picked.length < MIN_ITEMS) return null;
  return {
    id: `weak-${lang}`,
    lang,
    stage: 0,
    index: 0,
    title: 'Your weak spots',
    goal: keys.map((k) => describeWeakSpot(k, lang)).join('; '),
    items: picked,
    phrases: [],
    dialogue: [],
  };
}
