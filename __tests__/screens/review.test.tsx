import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
let mockOutcome: (id: string) => 'correct' | 'wrong' | 'retry' = () => 'correct';
let mockTonesOnly = false;
let mockHinted = false;
jest.mock('../../src/components/SpeakPanel', () => ({
  SpeakPanel: ({ item, mode, onResult }: any) => {
    const { Pressable: P, Text: T } = require('react-native');
    return <P onPress={() => onResult({ outcome: mockOutcome(item.id), tonesOnly: mockTonesOnly, hinted: mockHinted, score: 100 })}><T>{`answer ${mode} ${item.id}`}</T></P>;
  },
}));

import ReviewScreen from '../../src/app/review/[lang]';
import { getStages } from '../../src/content/course';
import { deckEntries } from '../../src/review/deck';
import { loadCards, syncDeck } from '../../src/review/store';
import { loadProgress } from '../../src/state/progress';

const DAY = 24 * 3600 * 1000;
const unit = getStages('mandarin')[0].units[0];
const Stub = () => <Text>home</Text>;

async function learnedLongAgo() {
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [unit.id] }));
  const entries = deckEntries('mandarin', await loadProgress('mandarin'), []);
  await syncDeck('mandarin', entries, new Date(Date.now() - 30 * DAY));
  return entries;
}

beforeEach(async () => { await AsyncStorage.clear(); mockOutcome = () => 'correct'; mockTonesOnly = false; mockHinted = false; });

test('each due word is asked once from the English; answers reschedule it (wrong comes back sooner)', async () => {
  const entries = await learnedLongAgo();
  const missed = entries[1].item.id;
  mockOutcome = (id) => (id === missed ? 'wrong' : 'correct');
  const view = await renderRouter({ 'review/[lang]': ReviewScreen, index: Stub }, { initialUrl: '/review/mandarin' });
  for (let i = 0; i < entries.length; i++) {
    await fireEvent.press(await view.findByText(/^answer recall /));
    await fireEvent.press(await view.findByText('Continue'));
  }
  expect(await view.findByText(`${entries.length} reviewed`)).toBeTruthy();
  expect(view.getByText(new RegExp(entries[1].item.text))).toBeTruthy();
  const cards = await loadCards('mandarin');
  const now = Date.now();
  expect(cards[entries[0].item.id].due.getTime()).toBeGreaterThan(now + 2 * DAY);
  expect(cards[missed].due.getTime()).toBeLessThan(cards[entries[0].item.id].due.getTime());
});

test('three "try again" on one word count as a miss, and a later pass can’t undo it', async () => {
  const entries = await learnedLongAgo();
  let tries = 0;
  mockOutcome = () => (tries++ < 3 ? 'retry' : 'correct');
  const view = await renderRouter({ 'review/[lang]': ReviewScreen, index: Stub }, { initialUrl: '/review/mandarin' });
  const btn = await view.findByText(/^answer recall /);
  for (let i = 0; i < 3; i++) await fireEvent.press(btn);
  await fireEvent.press(btn); // records again and "passes": ignored
  await fireEvent.press(await view.findByText('Continue'));
  await view.findByText(`2 / ${entries.length}`);
  const card = (await loadCards('mandarin'))[entries[0].item.id];
  expect(card.due.getTime()).toBeLessThan(Date.now() + 1.5 * DAY); // graded Again
});

test('a word said with a hint wasn’t remembered: it comes back as soon as a missed one', async () => {
  const entries = await learnedLongAgo();
  mockHinted = true;
  const view = await renderRouter({ 'review/[lang]': ReviewScreen, index: Stub }, { initialUrl: '/review/mandarin' });
  await fireEvent.press(await view.findByText(/^answer recall /));
  await fireEvent.press(await view.findByText('Continue'));
  await view.findByText(`2 / ${entries.length}`);
  expect((await loadCards('mandarin'))[entries[0].item.id].due.getTime()).toBeLessThan(Date.now() + 1.5 * DAY);
});

test('a word you can’t say now can be skipped: it comes back as soon as a missed one', async () => {
  const entries = await learnedLongAgo();
  const view = await renderRouter({ 'review/[lang]': ReviewScreen, index: Stub }, { initialUrl: '/review/mandarin' });
  await fireEvent.press(await view.findByText('Skip'));
  await view.findByText(`2 / ${entries.length}`);
  expect((await loadCards('mandarin'))[entries[0].item.id].due.getTime()).toBeLessThan(Date.now() + 1.5 * DAY);
});

test('a pass with sounds not checked (offline) is graded Hard, not Good', async () => {
  const entries = await learnedLongAgo();
  mockTonesOnly = true;
  const view = await renderRouter({ 'review/[lang]': ReviewScreen, index: Stub }, { initialUrl: '/review/mandarin' });
  await fireEvent.press(await view.findByText(/^answer recall /));
  await fireEvent.press(await view.findByText('Continue'));
  await view.findByText(`2 / ${entries.length}`);
  const hard = (await loadCards('mandarin'))[entries[0].item.id];
  mockTonesOnly = false;
  await fireEvent.press(await view.findByText(/^answer recall /));
  await fireEvent.press(await view.findByText('Continue'));
  await view.findByText(`3 / ${entries.length}`);
  const good = (await loadCards('mandarin'))[entries[1].item.id];
  expect(hard.due.getTime()).toBeLessThan(good.due.getTime());
});

test('if reviews can’t be loaded, it says so (not "all caught up")', async () => {
  (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('disk'));
  const view = await renderRouter({ 'review/[lang]': ReviewScreen, index: Stub }, { initialUrl: '/review/mandarin' });
  expect(await view.findByText(/Couldn’t load your reviews/)).toBeTruthy();
  expect(view.queryByText(/All caught up/)).toBeNull();
});

test('nothing due: says you are all caught up', async () => {
  const view = await renderRouter({ 'review/[lang]': ReviewScreen, index: Stub }, { initialUrl: '/review/mandarin' });
  expect(await view.findByText(/All caught up/)).toBeTruthy();
});

// Runs last: its overlapping presses leave the test renderer's act() state unusable for later tests.
test('a quick double tap on Continue moves on one word, not two', async () => {
  const entries = await learnedLongAgo();
  const view = await renderRouter({ 'review/[lang]': ReviewScreen, index: Stub }, { initialUrl: '/review/mandarin' });
  await fireEvent.press(await view.findByText(/^answer recall /));
  const cont = await view.findByText('Continue');
  await Promise.all([fireEvent.press(cont), fireEvent.press(cont)]);
  expect(await view.findByText(`2 / ${entries.length}`)).toBeTruthy();
});
