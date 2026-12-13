import { Text } from 'react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PracticeTab from '../../src/app/(tabs)/drills';
import { getStages } from '../../src/content/course';

beforeEach(() => AsyncStorage.clear());
const Stub = () => <Text>stub</Text>;
const routes = { drills: PracticeTab, 'practice/index': Stub, 'weak/[lang]': Stub, 'review/[lang]': Stub, 'shadow/[lang]': Stub };

test('lists Shadowing and Free practice', async () => {
  const view = await renderRouter(routes, { initialUrl: '/drills' });
  expect(await view.findByText('Shadowing')).toBeTruthy();
  expect(view.getByText('Free practice')).toBeTruthy();
});

test('Practise my weak spots appears, in plain words, once a weak spot has happened twice', async () => {
  await AsyncStorage.setItem('weakspots.mandarin', JSON.stringify({ 'tone:3>2': 2.5, 'tone:1>4': 1 }));
  const view = await renderRouter(routes, { initialUrl: '/drills' });
  expect(await view.findByText('Practise my weak spots')).toBeTruthy();
  expect(view.getByText(/tone 3 comes out as tone 2/)).toBeTruthy();
  expect(view.queryByText(/tone 1 comes out as tone 4/)).toBeNull();
});

test('no weak-spot card without weak spots', async () => {
  const view = await renderRouter(routes, { initialUrl: '/drills' });
  await view.findByText('Shadowing');
  expect(view.queryByText('Practise my weak spots')).toBeNull();
});

test('Daily review card shows how many words are due', async () => {
  const unit = getStages('mandarin')[0].units[0];
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [unit.id] }));
  const { deckEntries } = jest.requireActual('../../src/review/deck');
  const { syncDeck } = jest.requireActual('../../src/review/store');
  const { loadProgress } = jest.requireActual('../../src/state/progress');
  const entries = deckEntries('mandarin', await loadProgress('mandarin'), []);
  await syncDeck('mandarin', entries, new Date(Date.now() - 30 * 24 * 3600 * 1000));
  const view = await renderRouter(routes, { initialUrl: '/drills' });
  expect(await view.findByText(`Daily review · ${entries.length} due`)).toBeTruthy();
});

test('Scenarios: locked until their lessons are done, saying which lessons open them', async () => {
  const view = await renderRouter(routes, { initialUrl: '/drills' });
  expect(await view.findByText('🔒 Restaurant')).toBeTruthy();
  expect(view.getByText('Opens after: Order a drink, At a restaurant, Shopping and paying')).toBeTruthy();
  expect(view.getByText('🔒 Taxi')).toBeTruthy();
  expect(view.getByText('🔒 Family dinner')).toBeTruthy();
});

test('a scenario whose lessons are done opens its conversation', async () => {
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: ['m1-u15', 'm2-u3', 'm2-u1'] }));
  const view = await renderRouter({ ...routes, 'unit/[id]/play': Stub }, { initialUrl: '/drills' });
  const { fireEvent } = jest.requireActual('@testing-library/react-native');
  await fireEvent.press(await view.findByText('🍜 Restaurant'));
  expect(view).toHavePathname('/unit/ms-u1/play');
  expect(view).toHaveSearchParams({ id: 'ms-u1', part: 'conversation' });
});

test('with Cantonese chosen, the Cantonese scenarios show their Cantonese lessons', async () => {
  await AsyncStorage.setItem('ui.language', 'cantonese');
  const view = await renderRouter(routes, { initialUrl: '/drills' });
  expect(await view.findByText(`Opens after: ${['c1-u15', 'c2-u3', 'c2-u1'].map((id) => require('../../src/content/course').getUnit(id).title).join(', ')}`)).toBeTruthy();
});
