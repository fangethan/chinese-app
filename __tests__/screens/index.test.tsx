import { Text } from 'react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Home from '../../src/app/index';
import { getStages } from '../../src/content/course';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

beforeEach(() => AsyncStorage.clear());
const Stub = () => <Text>stub</Text>;
const routes = { index: Home, calibrate: Stub, 'practice/index': Stub, 'unit/[id]': Stub, settings: Stub, 'weak/[lang]': Stub };

test('home renders the calibrate banner without crashing', async () => {
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByText('Calibrate your voice')).toBeTruthy();
});

test('shows Stage 0 with the first unit open and the rest locked, plus Free practice', async () => {
  const units = getStages('mandarin')[0].units;
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByText(/Stage 0/)).toBeTruthy();
  expect(view.getByLabelText(`${units[0].title}, open`)).toBeTruthy();
  for (const u of units.slice(1)) expect(view.getByLabelText(`${u.title}, locked`)).toBeTruthy();
  expect(view.getAllByLabelText('Stage test, locked')).toHaveLength(3); // Stages 0, 1 and 2
  expect(view.getByText(/Stage 1 · Survival/)).toBeTruthy();
  expect(view.getByText(/Stage 2 · Everyday/)).toBeTruthy();
  expect(view.getByText(/Stage 3 · Conversational: coming next/)).toBeTruthy();
  expect(view.getByText('Free practice')).toBeTruthy();
});

test('a finished unit shows as done and opens the next one', async () => {
  const units = getStages('mandarin')[0].units;
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [units[0].id] }));
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByLabelText(`${units[0].title}, done`)).toBeTruthy();
  if (units[1]) expect(view.getByLabelText(`${units[1].title}, open`)).toBeTruthy();
});

test('Practise my weak spots appears, in plain words, once a weak spot has happened twice', async () => {
  await AsyncStorage.setItem('weakspots.mandarin', JSON.stringify({ 'tone:3>2': 2.5, 'tone:1>4': 1 }));
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByText('Practise my weak spots')).toBeTruthy();
  expect(view.getByText(/tone 3 comes out as tone 2/)).toBeTruthy();
  expect(view.queryByText(/tone 1 comes out as tone 4/)).toBeNull();
});

test('no weak-spot card without weak spots', async () => {
  const view = await renderRouter(routes, { initialUrl: '/' });
  await view.findByText(/Stage 0/);
  expect(view.queryByText('Practise my weak spots')).toBeNull();
});

test('Cantonese: once Stage 1 is open, units not yet done offer a test-out; Mandarin never does', async () => {
  const s1 = getStages('cantonese')[1].units;
  await AsyncStorage.setItem('ui.language', 'cantonese');
  await AsyncStorage.setItem('progress.cantonese', JSON.stringify({ tests: { 0: { score: 90, passed: true } }, doneUnits: [s1[0].id] }));
  const view = await renderRouter({ ...routes, 'testout/[id]': Stub }, { initialUrl: '/' });
  expect(await view.findByLabelText(`Test out of ${s1[1].title}`)).toBeTruthy();
  expect(view.queryByLabelText(`Test out of ${s1[0].title}`)).toBeNull(); // already done
  expect(view.queryByLabelText(`Test out of ${getStages('cantonese')[0].units[0].title}`)).toBeNull(); // Stage 0: placement instead
});

test('Mandarin has no test-out', async () => {
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ tests: { 0: { score: 90, passed: true } } }));
  const view = await renderRouter(routes, { initialUrl: '/' });
  await view.findByText(/Stage 1/);
  expect(view.queryByLabelText(/^Test out of/)).toBeNull();
});

test('Stage 1 stories are locked until its lessons are done, then open, then show your best score', async () => {
  const s1 = getStages('mandarin')[1];
  const [first, second] = s1.stories;
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ tests: { 0: { score: 90, passed: true } } }));
  let view = await renderRouter({ ...routes, 'story/[id]': Stub }, { initialUrl: '/' });
  expect(await view.findByLabelText(`Story: ${first.title}, locked`)).toBeTruthy();
  await view.unmount();
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({
    tests: { 0: { score: 90, passed: true } }, doneUnits: s1.units.map((u) => u.id), stories: { [first.id]: { score: 75 } },
  }));
  view = await renderRouter({ ...routes, 'story/[id]': Stub }, { initialUrl: '/' });
  expect(await view.findByLabelText(`Story: ${first.title}, done`)).toBeTruthy();
  expect(view.getByText(/Best score 75%/)).toBeTruthy();
  expect(view.getByLabelText(`Story: ${second.title}, open`)).toBeTruthy();
});

test('Daily review card shows how many words are due, and opens the review', async () => {
  const unit = getStages('mandarin')[0].units[0];
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [unit.id] }));
  const { deckEntries } = jest.requireActual('../../src/review/deck');
  const { syncDeck } = jest.requireActual('../../src/review/store');
  const { loadProgress } = jest.requireActual('../../src/state/progress');
  const entries = deckEntries('mandarin', await loadProgress('mandarin'), []);
  await syncDeck('mandarin', entries, new Date(Date.now() - 30 * 24 * 3600 * 1000));
  const view = await renderRouter({ ...routes, 'review/[lang]': Stub }, { initialUrl: '/' });
  expect(await view.findByText(`Daily review · ${entries.length} due`)).toBeTruthy();
});

test('no Daily review card before anything has been learned', async () => {
  const view = await renderRouter(routes, { initialUrl: '/' });
  await view.findByText(/Stage 0/);
  expect(view.queryByText(/Daily review/)).toBeNull();
});

test('a Shadowing link sits next to Free practice', async () => {
  const view = await renderRouter({ ...routes, 'shadow/[lang]': Stub }, { initialUrl: '/' });
  expect(await view.findByText('Shadowing')).toBeTruthy();
});
