import { Text } from 'react-native';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Home from '../../src/app/(tabs)/index';
import { getStages } from '../../src/content/course';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

let mockTargetFails = false;
jest.mock('../../src/offline/readiness', () => ({
  translationTarget: async (l: string) => {
    if (mockTargetFails) throw new Error('no language list');
    return l === 'mandarin' ? 'zh-Hans' : 'zh-Hant';
  },
}));
let mockInstalled: boolean | null = true;
const mockPrepare = jest.fn(async (..._a: unknown[]) => true);
jest.mock('../../src/lookup/translate', () => ({
  translationInstalled: async () => mockInstalled,
  prepareTranslations: async (pairs: [string, string][]) => {
    let ok = true;
    for (const [f, to] of pairs) ok = (await mockPrepare(f, to)) && ok;
    return ok;
  },
}));

beforeEach(() => { mockInstalled = true; mockTargetFails = false; mockPrepare.mockClear(); return AsyncStorage.clear(); });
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

test('first open: the free sentence translator is offered until it is downloaded', async () => {
  mockInstalled = false;
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByText('Translate whole sentences')).toBeTruthy();
  await fireEvent.press(view.getByLabelText('Download the free translator'));
  expect(mockPrepare).toHaveBeenCalledWith('en', 'zh-Hans');
  expect(mockPrepare).toHaveBeenCalledWith('en', 'zh-Hant');
  expect(view.queryByText('Translate whole sentences')).toBeNull();
});

test('tapping Download again while iOS is asking starts no second download', async () => {
  mockInstalled = false;
  let finish = () => {};
  mockPrepare.mockImplementationOnce(() => new Promise<boolean>((r) => { finish = () => r(true); }));
  const view = await renderRouter(routes, { initialUrl: '/' });
  const button = await view.findByLabelText('Download the free translator');
  await fireEvent.press(button);
  await fireEvent.press(button);
  expect(mockPrepare).toHaveBeenCalledTimes(1);
  finish();
  await waitFor(() => expect(view.queryByText('Translate whole sentences')).toBeNull());
  expect(mockPrepare).toHaveBeenCalledTimes(2); // Mandarin, then Cantonese: once each
});

test('if the download can\'t start, it says so and the button still works', async () => {
  mockInstalled = false;
  const view = await renderRouter(routes, { initialUrl: '/' });
  const button = await view.findByLabelText('Download the free translator');
  mockTargetFails = true;
  await fireEvent.press(button);
  expect(await view.findByText(/Connect to Wi-Fi/)).toBeTruthy();
  mockTargetFails = false;
  await fireEvent.press(button);
  await waitFor(() => expect(view.queryByText('Translate whole sentences')).toBeNull());
});

test.each<[boolean | null, string]>([[true, 'downloaded'], [null, 'an iPhone that cannot translate']])('no translator offer when %s (%s)', async (installed) => {
  mockInstalled = installed;
  const view = await renderRouter(routes, { initialUrl: '/' });
  await view.findAllByText(/Stage 0/);
  expect(view.queryByText('Translate whole sentences')).toBeNull();
});

test('"Not now" hides the translator offer, and it stays hidden', async () => {
  mockInstalled = false;
  const view = await renderRouter(routes, { initialUrl: '/' });
  await fireEvent.press(await view.findByText('Not now'));
  expect(view.queryByText('Translate whole sentences')).toBeNull();
  expect(await AsyncStorage.getItem('translatorOffer.dismissed')).toBe('1');
});

test('once dismissed, the translator offer is not shown again', async () => {
  mockInstalled = false;
  await AsyncStorage.setItem('translatorOffer.dismissed', '1');
  const view = await renderRouter(routes, { initialUrl: '/' });
  await view.findAllByText(/Stage 0/);
  expect(view.queryByText('Translate whole sentences')).toBeNull();
});

test('a failed translator download says to connect to Wi-Fi and keeps the offer', async () => {
  mockInstalled = false;
  mockPrepare.mockImplementation(async () => false);
  const view = await renderRouter(routes, { initialUrl: '/' });
  await fireEvent.press(await view.findByLabelText('Download the free translator'));
  expect(await view.findByText(/Connect to Wi-Fi/)).toBeTruthy();
  expect(view.getByText('Translate whole sentences')).toBeTruthy();
  mockPrepare.mockImplementation(async () => true);
});
