import { Pressable, Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

/** Fake exercises: buttons that report a result, labelled with the exercise. */
let mockOutcomeFor: (kind: string, itemId: string) => 'correct' | 'wrong' | 'retry' = () => 'correct';
jest.mock('../../src/components/SpeakPanel', () => ({
  SpeakPanel: ({ item, mode, onResult }: any) => {
    const { Pressable: P, Text: T } = require('react-native');
    return <P onPress={() => onResult({ outcome: mockOutcomeFor(mode, item.id), tonesOnly: false })}><T>{`answer ${mode} ${item.id}`}</T></P>;
  },
}));
jest.mock('../../src/components/ToneIdExercise', () => ({
  ToneIdExercise: ({ item, onResult }: any) => {
    const { Pressable: P, Text: T } = require('react-native');
    return <P onPress={() => onResult({ outcome: 'correct', tonesOnly: false })}><T>{`answer tone-id ${item.id}`}</T></P>;
  },
}));
const mockMarkUnitDone = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/state/progress', () => ({ markUnitDone: (...a: unknown[]) => mockMarkUnitDone(...a) }));
jest.mock('../../src/content/course', () => {
  const { buildItems } = require('../../src/content/practice');
  const unit = {
    id: 'tu', lang: 'mandarin', stage: 0, index: 0, title: 'Test unit', goal: 'g', phrases: [], dialogue: [],
    items: buildItems('mandarin', [
      { id: 'a', text: '妈', roman: 'ma1', english: 'mum' },
      { id: 'b', text: '马', roman: 'ma3', english: 'horse' },
    ]),
  };
  return { getUnit: (id: string) => (id === 'tu' ? unit : undefined) };
});

import UnitScreen from '../../src/app/unit/[id]';

const Home = () => <Text>home</Text>;
beforeEach(() => { mockMarkUnitDone.mockClear(); mockOutcomeFor = () => 'correct'; });

async function answerNext(view: Awaited<ReturnType<typeof renderRouter>>) {
  const btn = await view.findByText(/^answer /);
  const label = (btn.props.children as string);
  await fireEvent.press(btn);
  const cont = view.queryByText('Continue');
  if (cont) await fireEvent.press(cont);
  return label;
}

test('walks a 2-item unit to the end, saves it as done and shows a summary', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]': UnitScreen }, { initialUrl: '/unit/tu' });
  expect(await view.findByText('Hear it')).toBeTruthy();
  const seen: string[] = [];
  for (let i = 0; i < 8; i++) seen.push(await answerNext(view));
  expect(seen.slice(0, 2)).toEqual(['answer tone-id a', 'answer tone-id b']);
  expect(await view.findByText(/Unit complete/)).toBeTruthy();
  expect(mockMarkUnitDone).toHaveBeenCalledWith('mandarin', 'tu', { done: ['a', 'b'], struggling: [], tonesOnly: [] });
  expect(view.getByText('Back to course')).toBeTruthy();
});

test('a wrong answer brings the item back later', async () => {
  let wrongOnce = true;
  mockOutcomeFor = (_k, id) => { if (id === 'a' && wrongOnce) { wrongOnce = false; return 'wrong'; } return 'correct'; };
  const view = await renderRouter({ index: Home, 'unit/[id]': UnitScreen }, { initialUrl: '/unit/tu' });
  const seen: string[] = [];
  for (let i = 0; i < 9; i++) seen.push(await answerNext(view));
  expect(seen.filter((s) => s.endsWith(' a') && !s.includes('tone-id'))).toHaveLength(4); // 1 wrong + 3 correct
  expect(await view.findByText(/Unit complete/)).toBeTruthy();
});

test('unknown unit shows a message', async () => {
  const view = await renderRouter({ index: Home, 'unit/[id]': UnitScreen }, { initialUrl: '/unit/nope' });
  expect(await view.findByText('Unit not found.')).toBeTruthy();
});

test('three "try again" results on one exercise count as wrong, so an unjudgeable item cannot block the unit', async () => {
  mockOutcomeFor = (kind, id) => (id === 'b' && kind !== 'tone-id' ? 'retry' : 'correct');
  const view = await renderRouter({ index: Home, 'unit/[id]': UnitScreen }, { initialUrl: '/unit/tu' });
  for (let i = 0; i < 80 && !view.queryByText(/Unit complete/); i++) {
    const btn = view.queryByText(/^answer /);
    if (btn) await fireEvent.press(btn);
    const cont = view.queryByText('Continue');
    if (cont) await fireEvent.press(cont);
  }
  expect(view.getByText(/Unit complete/)).toBeTruthy();
  expect(mockMarkUnitDone).toHaveBeenCalledWith('mandarin', 'tu', { done: ['a'], struggling: ['b'], tonesOnly: [] });
});

void Pressable;
