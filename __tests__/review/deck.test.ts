import AsyncStorage from '@react-native-async-storage/async-storage';
import { Rating } from 'ts-fsrs';
import { getStages } from '../../src/content/course';
import { deckEntries, dueEntries, myWordItems } from '../../src/review/deck';
import { loadCards, recordReview, syncDeck } from '../../src/review/store';
import type { Progress } from '../../src/state/progress';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const DAY = 24 * 3600 * 1000;
const now = new Date('2026-12-09T09:00:00');
const progress = (over: Partial<Progress> = {}): Progress => ({
  doneUnits: [], struggling: [], tonesOnly: [], tests: {}, flagged: [], fastTracked: [], stories: {}, ...over,
});
const s0 = getStages('mandarin')[0];
const zhou = { simplified: '粥', traditional: '粥', pinyin: 'zhou1', jyutping: 'zuk1', english: 'porridge' };

beforeEach(() => AsyncStorage.clear());

test('the deck is the words and phrases of done units, plus struggling and test-missed items, plus My words', () => {
  const u = s0.units[0];
  const other = s0.units[3].items[0];
  const missed = s0.units[4].items[0];
  const entries = deckEntries('mandarin', progress({ doneUnits: [u.id], struggling: [other.id], flagged: [missed.id] }), [zhou]);
  const ids = entries.map((e) => e.item.id);
  for (const i of [...u.items, ...u.phrases]) expect(ids).toContain(i.id);
  expect(entries.find((e) => e.item.id === other.id)?.missed).toBe(true);
  expect(entries.find((e) => e.item.id === missed.id)?.missed).toBe(true);
  expect(entries.find((e) => e.item.id === u.items[0].id)?.missed).toBe(false);
  expect(entries.some((e) => e.item.text === '粥')).toBe(true);
  expect(new Set(ids).size).toBe(ids.length);
});

test('skipped units count as done; nothing from units not reached', () => {
  const u = s0.units[2];
  const ids = deckEntries('mandarin', progress({ fastTracked: [u.id] }), []).map((e) => e.item.id);
  expect(ids).toEqual(expect.arrayContaining(u.items.map((i) => i.id)));
  expect(ids).not.toContain(s0.units[5].items[0].id);
});

test('My words become reviewable items in each language; overlong or unreadable ones are left out', () => {
  expect(myWordItems('mandarin', [zhou])[0]).toEqual(expect.objectContaining({ text: '粥', lang: 'mandarin' }));
  expect(myWordItems('cantonese', [zhou])[0]).toEqual(expect.objectContaining({ text: '粥', lang: 'cantonese' }));
  const n = (k: number, s: string) => Array(k).fill(s).join(' ');
  const long = { ...zhou, simplified: '一'.repeat(21), traditional: '一'.repeat(21), pinyin: n(21, 'yi1'), jyutping: n(21, 'jat1') };
  const broken = { ...zhou, simplified: '绿', traditional: '綠', pinyin: 'lu:4', jyutping: '' };
  expect(myWordItems('mandarin', [long])).toEqual([]);
  expect(myWordItems('mandarin', [broken])[0]?.syllables[0].base).toBe('lü'); // CEDICT writes ü as u:
  expect(myWordItems('cantonese', [broken])).toEqual([]);
});

test('a saved phrase (a whole sentence from Look it up) comes back in review in both languages', () => {
  const order = { simplified: '我要一杯少冰少糖的乌龙茶', traditional: '我要一杯少冰少糖嘅烏龍茶',
    pinyin: 'wo3 yao4 yi1 bei1 shao3 bing1 shao3 tang2 de5 wu1 long2 cha2',
    jyutping: 'ngo5 jiu3 jat1 bui1 siu2 bing1 siu2 tong4 ge3 wu1 lung4 caa4', english: 'An oolong tea, less ice, less sugar' };
  expect(myWordItems('mandarin', [order])[0]).toEqual(expect.objectContaining({ text: '我要一杯少冰少糖的乌龙茶', english: 'An oolong tea, less ice, less sugar' }));
  expect(myWordItems('cantonese', [order])[0]?.syllables).toHaveLength(12);
});

test('syncing adds new cards (learned: later; missed: now) and never resets existing ones', async () => {
  const u = s0.units[0];
  const entries = deckEntries('mandarin', progress({ doneUnits: [u.id], struggling: [s0.units[3].items[0].id] }), []);
  await syncDeck('mandarin', entries, now);
  let cards = await loadCards('mandarin');
  expect(cards[u.items[0].id].due.getTime()).toBeGreaterThan(now.getTime() + DAY / 2);
  expect(cards[s0.units[3].items[0].id].due.getTime()).toBeLessThanOrEqual(now.getTime());
  await recordReview('mandarin', u.items[0].id, Rating.Again, new Date(now.getTime() + 5 * DAY));
  const afterReview = (await loadCards('mandarin'))[u.items[0].id];
  await syncDeck('mandarin', entries, new Date(now.getTime() + 6 * DAY));
  cards = await loadCards('mandarin');
  expect(cards[u.items[0].id]).toEqual(afterReview);
});

test('due today: oldest first, up to the limit, including later today; unknown ids skipped', async () => {
  const u = s0.units[0];
  const entries = deckEntries('mandarin', progress({ doneUnits: [u.id] }), []);
  await syncDeck('mandarin', entries, now);
  const cards = await loadCards('mandarin');
  cards['gone-id'] = cards[u.items[0].id];
  const tomorrowish = new Date(now.getTime() + 10 * DAY);
  const due = dueEntries(entries, cards, tomorrowish, 2);
  expect(due).toHaveLength(2);
  expect(due.every((e) => e.item.id !== 'gone-id')).toBe(true);
  const dues = due.map((e) => cards[e.item.id].due.getTime());
  expect(dues).toEqual([...dues].sort((a, b) => a - b));
  const tonight = new Date(now); tonight.setHours(23, 0, 0, 0);
  const one = { ...cards[u.items[0].id], due: tonight };
  expect(dueEntries([entries[0]], { [entries[0].item.id]: one }, now, 20)).toHaveLength(1);
});

test('a corrupt store is treated as empty', async () => {
  await AsyncStorage.setItem('review.mandarin', '{broken');
  expect(await loadCards('mandarin')).toEqual({});
});

test('a word missed later (e.g. in a stage test) becomes due now even though it already has a card — once', async () => {
  const u = s0.units[0];
  const word = u.items[0].id;
  await syncDeck('mandarin', deckEntries('mandarin', progress({ doneUnits: [u.id] }), []), now);
  expect((await loadCards('mandarin'))[word].due.getTime()).toBeGreaterThan(now.getTime() + DAY / 2);
  const later = new Date(now.getTime() + DAY / 4);
  const flagged = deckEntries('mandarin', progress({ doneUnits: [u.id], flagged: [word] }), []);
  await syncDeck('mandarin', flagged, later);
  expect((await loadCards('mandarin'))[word].due.getTime()).toBeLessThanOrEqual(later.getTime());
  await recordReview('mandarin', word, Rating.Good, later);
  const afterReview = (await loadCards('mandarin'))[word];
  await syncDeck('mandarin', flagged, new Date(later.getTime() + DAY));
  expect((await loadCards('mandarin'))[word]).toEqual(afterReview); // not reset again on every sync
});

test('a saved card with an unreadable date is dropped and re-created', async () => {
  const u = s0.units[0];
  await AsyncStorage.setItem('review.mandarin', JSON.stringify({ cards: { [u.items[0].id]: { due: 'nonsense' } }, missedApplied: [] }));
  expect(await loadCards('mandarin')).toEqual({});
  await syncDeck('mandarin', deckEntries('mandarin', progress({ doneUnits: [u.id] }), []), now);
  expect((await loadCards('mandarin'))[u.items[0].id].due.getTime()).not.toBeNaN();
});

test('My words: erhua (儿 read r5) is left out, and a word already in the course isn’t added twice', () => {
  const erhua = { simplified: '一点儿', traditional: '一點兒', pinyin: 'yi1 dian3 r5', jyutping: 'jat1 dim2 ji4', english: 'a little' };
  expect(myWordItems('mandarin', [erhua])).toEqual([]);
  const course = s0.units[0].items[0];
  const same = { simplified: course.text, traditional: course.text, pinyin: course.syllables.map((x) => x.base + x.tone).join(' '), jyutping: '', english: 'x' };
  const entries = deckEntries('mandarin', progress({ doneUnits: [s0.units[0].id] }), [same]);
  expect(entries.filter((e) => e.item.text === course.text)).toHaveLength(1);
});
