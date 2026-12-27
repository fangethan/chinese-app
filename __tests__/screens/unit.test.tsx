import { Pressable, StyleSheet, Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

/** Fake exercises: buttons that report a result, labelled with the exercise. */
let mockOutcomeFor: (kind: string, itemId: string) => 'correct' | 'wrong' | 'retry' = () => 'correct';
jest.mock('../../src/components/SpeakPanel', () => ({
  SpeakPanel: ({ item, mode, onResult, onBusyChange }: any) => {
    const { Pressable: P, Text: T, View: V } = require('react-native');
    return (
      <V>
        <P onPress={() => onResult({ outcome: mockOutcomeFor(mode, item.id), tonesOnly: false })}><T>{`answer ${mode} ${item.id}`}</T></P>
        <P onPress={() => onBusyChange?.(true)}><T>{`start recording ${item.id}`}</T></P>
      </V>
    );
  },
}));
const mockMarkUnitDone = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/state/progress', () => ({ markUnitDone: (...a: unknown[]) => mockMarkUnitDone(...a) }));
let mockSaved: unknown = null;
const mockSave = jest.fn(async (..._a: unknown[]) => {});
const mockClear = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/lessons/savedSession', () => ({
  saveSession: (...a: unknown[]) => mockSave(...a),
  clearSession: (...a: unknown[]) => mockClear(...a),
  loadSession: async () => mockSaved,
}));
jest.mock('../../src/components/UseItExercise', () => ({
  UseItExercise: ({ lineId, onResult }: any) => {
    const { Pressable: P, Text: T } = require('react-native');
    return <P onPress={() => onResult({ outcome: 'correct', tonesOnly: false })}><T>{`answer use ${lineId}`}</T></P>;
  },
}));
jest.mock('../../src/content/course', () => {
  const { buildItems } = require('../../src/content/practice');
  const items = buildItems('mandarin', [
    { id: 'a', text: '妈', roman: 'ma1', english: 'mum' },
    { id: 'b', text: '马', roman: 'ma3', english: 'horse' },
  ]);
  const unit = { id: 'tu', lang: 'mandarin', stage: 0, index: 0, title: 'Test unit', goal: 'g', phrases: [], dialogue: [], items };
  const [q, l] = buildItems('mandarin', [
    { id: 'q', text: '你好', roman: 'ni3 hao3', english: 'Hello' },
    { id: 'l', text: '你好', roman: 'ni3 hao3', english: 'Hello back' },
  ]);
  const talk = { ...unit, id: 'tc', dialogue: [{ speaker: 'them', item: q }, { speaker: 'you', item: l }] };
  const after = { ...unit, id: 'tu2', index: 1, title: 'Second unit' };
  const scenario = { ...talk, id: 'ts', title: 'Restaurant', requires: ['tu'] };
  return {
    getUnit: (id: string) => ({ tu: unit, tc: talk, tu2: after, ts: scenario } as Record<string, unknown>)[id],
    getStages: () => [{ stage: 0, title: 'S', units: [unit, after], stories: [] }],
  };
});

import UnitScreen from '../../src/app/unit/[id]/play';
import { createSession, nextExercise, recordOutcome } from '../../src/lessons/session';

const Home = () => <Text>home</Text>;
beforeEach(() => { mockMarkUnitDone.mockClear(); mockSave.mockClear(); mockClear.mockClear(); mockSaved = null; mockOutcomeFor = () => 'correct'; });

async function answerNext(view: Awaited<ReturnType<typeof renderRouter>>) {
  const btn = await view.findByText(/^answer /);
  const label = (btn.props.children as string);
  await fireEvent.press(btn);
  const cont = view.queryByText('Continue');
  if (cont) await fireEvent.press(cont);
  return label;
}

test('walks a 2-item unit to the end, saves it as done and shows a summary', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/tu/play' });
  expect(await view.findByText('Say it')).toBeTruthy();
  const seen: string[] = [];
  for (let i = 0; i < 4; i++) seen.push(await answerNext(view));
  expect(seen).toEqual(['answer say a', 'answer say b', 'answer recall a', 'answer recall b']);
  expect(await view.findByText(/Lesson complete/)).toBeTruthy();
  expect(mockMarkUnitDone).toHaveBeenCalledWith('mandarin', 'tu', { done: ['a', 'b'], struggling: [], tonesOnly: [] });
  expect(view.getByText('You got 2 of 2 right from memory.')).toBeTruthy();
  expect(view.getByText('Back to course')).toBeTruthy();
});

test('the bar says which question this is and how many there are', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/tu/play' });
  expect(await view.findByText('1 / 4')).toBeTruthy();
  for (let i = 0; i < 3; i++) await answerNext(view);
  expect(view.getByText('4 / 4')).toBeTruthy();
});

test('the finish screen leads straight on to the next lesson', async () => {
  const Next = () => <Text>next lesson page</Text>;
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen, 'unit/[id]/index': Next }, { initialUrl: '/unit/tu/play' });
  for (let i = 0; i < 4; i++) await answerNext(view);
  await fireEvent.press(await view.findByText('Next lesson: Second unit'));
  expect(await view.findByText('next lesson page')).toBeTruthy();
  expect(view).toHavePathname('/unit/tu2');
});

test('Continue after a wrong answer moves on: the word is not asked again in this lesson', async () => {
  mockOutcomeFor = (_k, id) => (id === 'a' ? 'wrong' : 'correct');
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/tu/play' });
  for (let i = 0; i < 4; i++) await answerNext(view);
  expect(await view.findByText(/Lesson complete/)).toBeTruthy();
  expect(view.getByText(/To practise again: 妈/)).toBeTruthy();
});

test('Skip moves on without speaking (quiet train, no microphone); the word comes back in review', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/tu/play' });
  for (let i = 0; i < 4; i++) await fireEvent.press(await view.findByText('Skip'));
  expect(await view.findByText(/Lesson complete/)).toBeTruthy();
  expect(mockMarkUnitDone).toHaveBeenCalledWith('mandarin', 'tu', { done: [], struggling: ['a', 'b'], tonesOnly: [] });
});

test('unknown unit shows a message', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/nope/play' });
  expect(await view.findByText('Lesson not found.')).toBeTruthy();
});

test('three "try again" results on one exercise count as wrong, so an unjudgeable item cannot block the unit', async () => {
  mockOutcomeFor = (_kind, id) => (id === 'b' ? 'retry' : 'correct');
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/tu/play' });
  for (let i = 0; i < 80 && !view.queryByText(/Lesson complete/); i++) {
    const btn = view.queryByText(/^answer /);
    if (btn) await fireEvent.press(btn);
    const cont = view.queryByText('Continue');
    if (cont) await fireEvent.press(cont);
  }
  expect(view.getByText(/Lesson complete/)).toBeTruthy();
  expect(mockMarkUnitDone).toHaveBeenCalledWith('mandarin', 'tu', { done: ['a'], struggling: ['b'], tonesOnly: [] });
});

test('progress is saved after every answer and cleared when the lesson is finished', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/tu/play' });
  await answerNext(view);
  expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({ unitId: 'tu', step: 1 }));
  for (let i = 0; i < 3; i++) await answerNext(view);
  expect(await view.findByText(/Lesson complete/)).toBeTruthy();
  expect(mockClear).toHaveBeenCalledWith('tu');
});

test('a saved lesson resumes where it was left', async () => {
  const { getUnit } = jest.requireMock('../../src/content/course');
  let s = createSession(getUnit('tu'));
  for (let i = 0; i < 2; i++) s = recordOutcome(s, nextExercise(s)!, 'correct'); // Say it a, Say it b
  mockSaved = s;
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/tu/play' });
  const next = nextExercise(s)!;
  expect(await view.findByText(`answer ${next.kind} ${next.itemId}`)).toBeTruthy();
  expect(view.queryByText('answer say a')).toBeNull();
});

test('◀ Previous shows the last word again for practice, and coming back keeps the answer you just gave', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/tu/play' });
  await answerNext(view); // say a
  await fireEvent.press(await view.findByText('answer say b')); // answered, not continued yet
  expect(view.getByText('Continue')).toBeTruthy();
  await fireEvent.press(view.getByText('◀ Previous'));
  expect(view.getByText('answer say a')).toBeTruthy();
  expect(view.queryByText('Continue')).toBeNull();
  await fireEvent.press(view.getByText('Back to the lesson'));
  await fireEvent.press(view.getByText('Continue'));
  expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({ step: 2 }));
});

test('◀ Previous is unusable while you are recording (one microphone), but keeps its place so Stop does not jump', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/tu/play' });
  await answerNext(view); // say a; next is say b
  expect(await view.findByText('◀ Previous')).toBeTruthy();
  await fireEvent.press(await view.findByText(/^start recording /));
  const back = view.getByText('◀ Previous', { includeHiddenElements: true });
  // On screen the opacities of all its parents multiply: it is invisible only if one of them is 0.
  let opacity = 1;
  for (let node = back.parent; node; node = node.parent) opacity *= StyleSheet.flatten(node.props.style)?.opacity ?? 1;
  expect(opacity).toBe(0);
  await fireEvent.press(back);
  expect(view.queryByText('Looking back · practice only')).toBeNull();
});

test('◀ Previous is hidden when it would show the word you are being asked right now', async () => {
  const { getUnit } = jest.requireMock('../../src/content/course');
  const one = { ...getUnit('tu'), items: getUnit('tu').items.slice(0, 1) };
  const { UnitPlayer } = jest.requireActual('../../src/components/UnitPlayer');
  const Host = () => <UnitPlayer unit={one} />;
  const view = await renderRouter({ index: Host }, { initialUrl: '/' });
  await answerNext(view); // say a; next is a again
  expect(await view.findByText(/^answer recall a/)).toBeTruthy();
  expect(view.queryByText('◀ Previous')).toBeNull();
});

test('practising just the conversation asks only your lines and never changes the lesson', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/tc/play?part=conversation' });
  expect(await view.findByText('answer use l')).toBeTruthy();
  await answerNext(view);
  expect(await view.findByText(/Conversation practised/)).toBeTruthy();
  expect(mockMarkUnitDone).not.toHaveBeenCalled();
  expect(mockSave).not.toHaveBeenCalled();
});

void Pressable;

test('a scenario ends with Back to Practice, and never changes the course', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]/play': UnitScreen }, { initialUrl: '/unit/ts/play?part=conversation' });
  await answerNext(view);
  expect(await view.findByText('Back to Practice')).toBeTruthy();
  expect(mockMarkUnitDone).not.toHaveBeenCalled();
});
