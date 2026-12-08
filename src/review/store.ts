import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Grade } from 'ts-fsrs';
import type { Language } from '../types';
import type { DeckEntry } from './deck';
import { fromStored, reviewCard, seedCard, toStored, type ReviewCard } from './scheduler';

/** Review cards per language, on the phone (design §7o). */
const key = (lang: Language) => `review.${lang}`;

export async function loadCards(lang: Language): Promise<Record<string, ReviewCard>> {
  const raw = await AsyncStorage.getItem(key(lang));
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as Record<string, Parameters<typeof fromStored>[0]>;
    return Object.fromEntries(Object.entries(data).map(([id, s]) => [id, fromStored(s)]));
  } catch {
    return {};
  }
}

async function save(lang: Language, cards: Record<string, ReviewCard>): Promise<void> {
  await AsyncStorage.setItem(key(lang), JSON.stringify(Object.fromEntries(Object.entries(cards).map(([id, c]) => [id, toStored(c)]))));
}

/** Writes run one after another, so two quick answers can't overwrite each other. */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run;
}

/** Add a card for every deck entry that has none; existing cards keep their schedule. */
export function syncDeck(lang: Language, entries: DeckEntry[], now: Date): Promise<Record<string, ReviewCard>> {
  return serial(async () => {
    const cards = await loadCards(lang);
    let added = false;
    for (const e of entries) {
      if (!cards[e.item.id]) { cards[e.item.id] = seedCard(now, e.missed); added = true; }
    }
    if (added) await save(lang, cards);
    return cards;
  });
}

export function recordReview(lang: Language, id: string, rating: Grade, now: Date): Promise<void> {
  return serial(async () => {
    const cards = await loadCards(lang);
    const card = cards[id];
    if (!card) return;
    cards[id] = reviewCard(card, rating, now);
    await save(lang, cards);
  });
}
