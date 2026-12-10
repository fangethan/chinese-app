import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Home from '../../src/app/(tabs)/index';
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
  expect(view.getAllByLabelText('Stage test, locked')).toHaveLength(1); // only the current stage is unfolded
  expect(view.getByText(/Stage 1 · Survival/)).toBeTruthy();
  expect(view.getByText(/Stage 2 · Everyday/)).toBeTruthy();
  expect(view.getByText(/Stage 3 · Conversational/)).toBeTruthy();
  expect(view.getByText(/Stage 4 · Independent/)).toBeTruthy();
  expect(view.getByText(/Stage 5 · Fluent/)).toBeTruthy();
  expect(view.getByText(/Stage 6 · Advanced/)).toBeTruthy();
  expect(view.queryByText(/coming next/)).toBeNull(); // every stage is built
});

test('a finished unit shows as done and opens the next one', async () => {
  const units = getStages('mandarin')[0].units;
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [units[0].id] }));
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByLabelText(`${units[0].title}, done`)).toBeTruthy();
  if (units[1]) expect(view.getByLabelText(`${units[1].title}, open`)).toBeTruthy();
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

test('a Review chip shows how many words are due', async () => {
  const unit = getStages('mandarin')[0].units[0];
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [unit.id] }));
  const { deckEntries } = jest.requireActual('../../src/review/deck');
  const { syncDeck } = jest.requireActual('../../src/review/store');
  const { loadProgress } = jest.requireActual('../../src/state/progress');
  const entries = deckEntries('mandarin', await loadProgress('mandarin'), []);
  await syncDeck('mandarin', entries, new Date(Date.now() - 30 * 24 * 3600 * 1000));
  const view = await renderRouter({ ...routes, 'review/[lang]': Stub }, { initialUrl: '/' });
  expect(await view.findByText(`Review · ${entries.length} due`)).toBeTruthy();
});

test('no Review chip before anything has been learned', async () => {
  const view = await renderRouter(routes, { initialUrl: '/' });
  await view.findByText(/Stage 0/);
  expect(view.queryByText(/Review ·/)).toBeNull();
});

test('Up next: a new learner is pointed at the first lesson', async () => {
  const u = getStages('mandarin')[0].units[0];
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByLabelText(`Up next: ${u.title}. Start`)).toBeTruthy();
});

test('Up next: a lesson in progress is offered first, as Continue', async () => {
  const units = getStages('mandarin')[0].units;
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [units[0].id] }));
  await AsyncStorage.setItem(`session.${units[1].id}`, '{}');
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByLabelText(`Up next: ${units[1].title}. Continue`)).toBeTruthy();
});

test('shows words learned and how far through the current stage you are', async () => {
  const units = getStages('mandarin')[0].units;
  const u = units[0];
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [u.id] }));
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByText(`${u.items.length + u.phrases.length} words learned`)).toBeTruthy();
  expect(view.getByText(`1 of ${units.length} lessons`)).toBeTruthy();
});

test('stages already passed fold away; tapping the header unfolds them', async () => {
  const s0 = getStages('mandarin')[0];
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: s0.units.map((u) => u.id), tests: { 0: { score: 90, passed: true } } }));
  const view = await renderRouter(routes, { initialUrl: '/' });
  await view.findByText(/Stage 0/);
  expect(view.queryByLabelText(`${s0.units[0].title}, done`)).toBeNull();
  await fireEvent.press(view.getByLabelText(/^Stage 0 · .*, show lessons/));
  expect(view.getByLabelText(`${s0.units[0].title}, done`)).toBeTruthy();
});

test('from day 5 of the 7-day free signing, the Learn tab warns to reinstall', async () => {
  await AsyncStorage.setItem('install.info', JSON.stringify({ installedAt: new Date(Date.now() - 5 * 86400000).toISOString(), embeddedId: 'b' }));
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByText(/Reinstall within 2 days/)).toBeTruthy();
});

test('no reinstall warning early in the week', async () => {
  await AsyncStorage.setItem('install.info', JSON.stringify({ installedAt: new Date(Date.now() - 86400000).toISOString(), embeddedId: 'b' }));
  const view = await renderRouter(routes, { initialUrl: '/' });
  await view.findByText(/Stage 0/);
  expect(view.queryByText(/Reinstall within/)).toBeNull();
});
