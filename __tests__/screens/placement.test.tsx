import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
let mockOutcomeFor: (itemId: string) => 'correct' | 'wrong' | 'retry' = () => 'correct';
let mockTonesOnly = false;
jest.mock('../../src/components/SpeakPanel', () => ({
  SpeakPanel: ({ item, onResult }: any) => {
    const { Pressable: P, Text: T } = require('react-native');
    return <P onPress={() => onResult({ outcome: mockOutcomeFor(item.id), tonesOnly: mockTonesOnly })}><T>{`answer ${item.id}`}</T></P>;
  },
}));
jest.mock('../../src/content/course', () => {
  const { buildItems } = require('../../src/content/practice');
  const mk = (id: string, index: number, raw: any[], tags: string[]) =>
    ({ id, lang: 'cantonese', stage: 0, index, title: id, goal: '', phrases: [], dialogue: [], placementTags: tags, items: buildItems('cantonese', raw) });
  const stage = { lang: 'cantonese', stage: 0, title: 'Sounds', units: [
    mk('u1', 0, [{ id: 'x1', text: '詩', roman: 'si1', english: 'poem' }, { id: 'x2', text: '史', roman: 'si2', english: 'history' }], ['t1', 't2']),
    mk('u2', 1, [{ id: 'y1', text: '十', roman: 'sap6', english: 'ten' }, { id: 'y2', text: '八', roman: 'baat3', english: 'eight' }], ['entering']),
  ] };
  return { getStage: () => stage, getStages: () => [stage] };
});

import Placement from '../../src/app/placement';
import { loadProgress } from '../../src/state/progress';

const Stub = () => <Text>stub</Text>;
beforeEach(async () => { await AsyncStorage.clear(); mockOutcomeFor = () => 'correct'; mockTonesOnly = false; });

test('asks to calibrate first when Cantonese calibration is missing', async () => {
  const view = await renderRouter({ placement: Placement, calibrate: Stub }, { initialUrl: '/placement' });
  expect(await view.findByText(/Calibrate your Cantonese voice first/)).toBeTruthy();
  expect(view.queryByText(/^answer /)).toBeNull();
});

test('while calibration is still loading, shows neither the check nor the calibrate prompt (no flash)', async () => {
  const getItem = jest.mocked(AsyncStorage.getItem);
  const real = getItem.getMockImplementation();
  getItem.mockImplementation(() => new Promise(() => {}));
  try {
    const view = await renderRouter({ placement: Placement, calibrate: Stub }, { initialUrl: '/placement' });
    expect(view.queryByText(/Say each word/)).toBeNull();
    expect(view.queryByText(/Calibrate your Cantonese voice first/)).toBeNull();
  } finally { getItem.mockImplementation(real); }
});

test('runs the check and fast-tracks only the units fully right', async () => {
  await AsyncStorage.setItem('profile.cantonese', JSON.stringify({ centerHz: 180, stPerChao: 2.2, calibrated: true }));
  mockOutcomeFor = (id) => (id === 'y2' ? 'wrong' : 'correct');
  const view = await renderRouter({ placement: Placement, index: Stub }, { initialUrl: '/placement' });
  for (let i = 0; i < 4; i++) {
    await fireEvent.press(await view.findByText(/^answer /));
    const c = view.queryByText('Continue');
    if (c) await fireEvent.press(c);
  }
  expect(await view.findByText(/Skipped 1 lesson/)).toBeTruthy();
  expect((await loadProgress('cantonese')).fastTracked).toEqual(['u1']);
});

test('"try again" three times counts as wrong and moves on', async () => {
  await AsyncStorage.setItem('profile.cantonese', JSON.stringify({ centerHz: 180, stPerChao: 2.2, calibrated: true }));
  mockOutcomeFor = (id) => (id === 'x1' ? 'retry' : 'correct');
  const view = await renderRouter({ placement: Placement, index: Stub }, { initialUrl: '/placement' });
  for (let i = 0; i < 3; i++) await fireEvent.press(await view.findByText('answer x1'));
  await fireEvent.press(await view.findByText('Continue'));
  expect(await view.findByText('answer x2')).toBeTruthy();
});

test('tones-only passes (sounds not checked) do not fast-track anything', async () => {
  await AsyncStorage.setItem('profile.cantonese', JSON.stringify({ centerHz: 180, stPerChao: 2.2, calibrated: true }));
  mockTonesOnly = true;
  const view = await renderRouter({ placement: Placement, index: Stub }, { initialUrl: '/placement' });
  for (let i = 0; i < 4; i++) {
    await fireEvent.press(await view.findByText(/^answer /));
    const c = view.queryByText('Continue');
    if (c) await fireEvent.press(c);
  }
  expect(await view.findByText(/Skipped 0 lessons/)).toBeTruthy();
  expect(view.getByText(/Settings → Ready for offline/)).toBeTruthy();
  expect((await loadProgress('cantonese')).fastTracked).toEqual([]);
});
