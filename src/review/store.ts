import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Grade } from 'ts-fsrs';
import type { Language } from '../types';
import type { DeckEntry } from './deck';
import { fromStored, reviewCard, seedCard, toStored, type ReviewCard } from './scheduler';

/** Review cards per language, on the phone (design §7o). */
const key = (lang: Language) => `review.${lang}`;

interface Deck {
  cards: Record<string, ReviewCard>;
  /** Missed or struggling items already made due once (those lists only grow: don't reset them on every sync). */
  missedApplied: string[];
}

async function loadDeck(lang: Language): Promise<Deck> {
  const raw = await AsyncStorage.getItem(key(lang));
  if (!raw) return { cards: {}, missedApplied: [] };
  try {
    const data = JSON.parse(raw) as { cards?: Record<string, Parameters<typeof fromStored>[0]>; missedApplied?: string[] };
    const cards: Record<string, ReviewCard> = {};
    for (const [id, s] of Object.entries(data.cards ?? {})) {
      const c = fromStored(s);
      if (!Number.isNaN(c.due.getTime())) cards[id] = c; // unreadable: dropped, re-created on the next sync
    }
    return { cards, missedApplied: Array.isArray(data.missedApplied) ? data.missedApplied : [] };
  } catch {
    return { cards: {}, missedApplied: [] };
  }
}

export async function loadCards(lang: Language): Promise<Record<string, ReviewCard>> {
  return (await loadDeck(lang)).cards;
}

async function save(lang: Language, deck: Deck): Promise<void> {
  const cards = Object.fromEntries(Object.entries(deck.cards).map(([id, c]) => [id, toStored(c)]));
  await AsyncStorage.setItem(key(lang), JSON.stringify({ cards, missedApplied: deck.missedApplied }));
}

/** Writes run one after another, so two quick answers can't overwrite each other. */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run;
}

/**
 * Add a card for every deck entry that has none (existing cards keep their schedule), and make an item
 * that has since been missed (stage test, struggling) due now — once per item.
 */
export function syncDeck(lang: Language, entries: DeckEntry[], now: Date): Promise<Record<string, ReviewCard>> {
  return serial(async () => {
    const deck = await loadDeck(lang);
    const applied = new Set(deck.missedApplied);
    let changed = false;
    for (const e of entries) {
      const id = e.item.id;
      if (!deck.cards[id]) { deck.cards[id] = seedCard(now, e.missed); changed = true; }
      else if (e.missed && !applied.has(id)) { deck.cards[id] = { ...deck.cards[id], due: now }; changed = true; }
      if (e.missed && !applied.has(id)) { applied.add(id); changed = true; }
    }
    if (changed) await save(lang, { cards: deck.cards, missedApplied: [...applied] });
    return deck.cards;
  });
}

export function recordReview(lang: Language, id: string, rating: Grade, now: Date): Promise<void> {
  return serial(async () => {
    const deck = await loadDeck(lang);
    const card = deck.cards[id];
    if (!card) return;
    deck.cards[id] = reviewCard(card, rating, now);
    await save(lang, deck);
  });
}
