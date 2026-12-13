import type { Language } from '../types';
import type { PracticeItem } from '../content/types';
import { getStages } from '../content/course';
import { buildItems } from '../content/practice';
import { isUnitDone, type Progress } from '../state/progress';
import type { MyWord } from '../state/myWords';
import type { ReviewCard } from './scheduler';

/** One reviewable item; `missed`: set aside or missed in a test, so it's due straight away. */
export interface DeckEntry { item: PracticeItem; missed: boolean }

/** Practisable My words and phrases (Chinese characters, up to 20), as items in `lang`. Unreadable ones are left out. */
export function myWordItems(lang: Language, words: MyWord[]): PracticeItem[] {
  const out: PracticeItem[] = [];
  for (const w of words) {
    const text = lang === 'mandarin' ? w.simplified : w.traditional;
    const roman = (lang === 'mandarin' ? w.pinyin : w.jyutping).toLowerCase().replace(/u:/g, 'ü');
    if (!/^\p{Script=Han}{1,20}$/u.test(text) || !roman.trim()) continue;
    // Erhua (儿 read r5): the speech recognizer usually drops the 儿, so it could never be passed.
    if (/(^|\s)r5(\s|$)/.test(roman)) continue;
    try {
      out.push(...buildItems(lang, [{ id: `myword-${lang}-${text}`, text, roman, english: w.english }]));
    } catch { /* reading doesn't fit the characters: skip */ }
  }
  return out;
}

/** Everything to review in `lang` (design §7o). */
export function deckEntries(lang: Language, progress: Progress, words: MyWord[]): DeckEntry[] {
  const missed = new Set([...progress.struggling, ...progress.flagged]);
  const byId = new Map<string, DeckEntry>();
  for (const stage of getStages(lang)) {
    for (const u of stage.units) {
      const done = isUnitDone(progress, u.id);
      for (const item of [...u.items, ...u.phrases]) {
        if (done || missed.has(item.id)) byId.set(item.id, { item, missed: missed.has(item.id) });
      }
    }
  }
  // A saved word that's already in the course keeps its course card only.
  const texts = new Set([...byId.values()].map((e) => e.item.text));
  for (const item of myWordItems(lang, words)) {
    if (!byId.has(item.id) && !texts.has(item.text)) { byId.set(item.id, { item, missed: false }); texts.add(item.text); }
  }
  return [...byId.values()];
}

/** Cards due by the end of today (local time), oldest first, at most `limit`. Ids no longer in the deck are skipped. */
export function dueEntries(entries: DeckEntry[], cards: Record<string, ReviewCard>, now: Date, limit: number): DeckEntry[] {
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);
  return entries
    .filter((e) => cards[e.item.id] && cards[e.item.id].due.getTime() <= endOfDay.getTime())
    .sort((a, b) => cards[a.item.id].due.getTime() - cards[b.item.id].due.getTime())
    .slice(0, limit);
}
