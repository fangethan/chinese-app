import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Language } from '../types';
import { loadProgress } from '../state/progress';
import { loadMyWords } from '../state/myWords';
import { deckEntries, dueEntries, type DeckEntry } from './deck';
import { syncDeck } from './store';

/** Bring the deck up to date and list what's due today (design §7o). */
export async function loadReview(lang: Language, now = new Date()): Promise<{ due: DeckEntry[]; deckSize: number }> {
  const [progress, words] = await Promise.all([loadProgress(lang), loadMyWords()]);
  const entries = deckEntries(lang, progress, words);
  const cards = await syncDeck(lang, entries, now);
  return { due: dueEntries(entries, cards, now, Number.MAX_SAFE_INTEGER), deckSize: entries.length };
}

/** Due count and deck size for the home card, reloaded when the screen regains focus. */
export function useReviewSummary(lang: Language): { due: number; deckSize: number } | null {
  const [summary, setSummary] = useState<{ due: number; deckSize: number } | null>(null);
  useFocusEffect(useCallback(() => {
    let alive = true;
    loadReview(lang).then((r) => { if (alive) setSummary({ due: r.due.length, deckSize: r.deckSize }); }).catch(() => {});
    return () => { alive = false; };
  }, [lang]));
  return summary;
}
