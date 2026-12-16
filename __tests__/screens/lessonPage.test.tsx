import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

let mockSaved: unknown = null;
let mockLoadPending = false;
const mockClear = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/lessons/savedSession', () => ({
  loadSession: () => (mockLoadPending ? new Promise(() => {}) : Promise.resolve(mockSaved)),
  clearSession: (...a: unknown[]) => mockClear(...a),
  saveSession: async () => {},
}));
let mockProgress: unknown = null;
jest.mock('../../src/state/progress', () => ({
  useProgress: () => mockProgress,
  isUnitDone: (p: { doneUnits: string[] }, id: string) => p.doneUnits.includes(id),
}));

import LessonPage from '../../src/app/unit/[id]/index';
import { getUnit } from '../../src/content/course';
import { createSession, nextExercise, recordOutcome } from '../../src/lessons/session';

const unit = getUnit('m1-u4')!;
const Play = () => <Text>playing</Text>;
const Practice = () => <Text>practising</Text>;
const routes = { 'unit/[id]/index': LessonPage, 'unit/[id]/play': Play, 'practice/[id]': Practice };
beforeEach(() => { mockLoadPending = false; mockSaved = null; mockClear.mockClear(); mockProgress = { doneUnits: [] }; });

test('shows the lesson’s parts: start, every word and phrase, and the conversation', async () => {
  const view = await renderRouter(routes, { initialUrl: `/unit/${unit.id}` });
  expect(await view.findByText(unit.title)).toBeTruthy();
  expect(view.getByText('Start')).toBeTruthy();
  expect(view.queryByText(/Continue where you left off/)).toBeNull();
  for (const i of [...unit.items, ...unit.phrases]) expect(view.getByText(i.text)).toBeTruthy();
  expect(view.getByText('Practise the conversation')).toBeTruthy();
});

test('a lesson in progress offers Continue (with how far you got) and Start again, which clears it', async () => {
  let s = createSession(unit);
  for (let i = 0; i < 3; i++) s = recordOutcome(s, nextExercise(s)!, 'correct');
  mockSaved = s;
  const view = await renderRouter(routes, { initialUrl: `/unit/${unit.id}` });
  expect(await view.findByText(/Continue where you left off/)).toBeTruthy();
  expect(view.getByText(/0 of 8 words learned · 3 of 24 right answers/)).toBeTruthy();
  await fireEvent.press(view.getByText('Start again'));
  expect(mockClear).toHaveBeenCalledWith(unit.id);
  expect(await view.findByText('playing')).toBeTruthy();
});

test('a finished lesson says so and can be done again', async () => {
  mockProgress = { doneUnits: [unit.id] };
  const view = await renderRouter(routes, { initialUrl: `/unit/${unit.id}` });
  expect(await view.findByText(/Done ✓/)).toBeTruthy();
  expect(view.getByText('Do it again')).toBeTruthy();
});

test('no Start button until the saved lesson has loaded (a quick tap can’t wipe your place)', async () => {
  mockLoadPending = true;
  const view = await renderRouter(routes, { initialUrl: `/unit/${unit.id}` });
  expect(await view.findByText(unit.title)).toBeTruthy();
  expect(view.queryByText('Start')).toBeNull();
  expect(view.queryByText('Do it again')).toBeNull();
});

test('tapping a word opens it on its own to practise', async () => {
  const view = await renderRouter(routes, { initialUrl: `/unit/${unit.id}` });
  await fireEvent.press(await view.findByText(unit.items[0].text));
  expect(await view.findByText('practising')).toBeTruthy();
});

describe('tones explained before the first tones lesson', () => {
  test('a Sounds lesson opens with what tones are, each tone with an example to play', async () => {
    const view = await renderRouter(routes, { initialUrl: '/unit/m0-u1' });
    expect(await view.findByText('How tones work')).toBeTruthy();
    expect(view.getByText(/pitch of your voice/)).toBeTruthy();
    expect(view.getByText(/low and dipping · horse/)).toBeTruthy();
    expect(view.getByLabelText('Play mǎ')).toBeTruthy();
  });

  test('Cantonese lists all six tones', async () => {
    const view = await renderRouter(routes, { initialUrl: '/unit/c0-u1' });
    expect(await view.findByText('How tones work')).toBeTruthy();
    for (const n of [1, 2, 3, 4, 5, 6]) expect(view.getByLabelText(`Play si${n}`)).toBeTruthy();
  });

  test('the later Sounds lessons do not repeat it', async () => {
    const view = await renderRouter(routes, { initialUrl: '/unit/m0-u2' });
    expect(await view.findByText('Tones 1 and 4')).toBeTruthy();
    expect(view.queryByText('How tones work')).toBeNull();
  });

  test('later lessons do not repeat it', async () => {
    const view = await renderRouter(routes, { initialUrl: `/unit/${unit.id}` });
    expect(await view.findByText(unit.title)).toBeTruthy();
    expect(view.queryByText('How tones work')).toBeNull();
  });
});
