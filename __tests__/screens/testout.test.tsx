import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
let mockOutcomeFor: (itemId: string) => 'correct' | 'wrong' = () => 'correct';
let mockTonesOnly = false;
jest.mock('../../src/components/SpeakPanel', () => ({
  SpeakPanel: ({ item, mode, hints = true, onResult }: any) => {
    const { Pressable: P, Text: T } = require('react-native');
    return <P onPress={() => onResult({ outcome: mockOutcomeFor(item.id), tonesOnly: mockTonesOnly })}><T>{`answer ${mode} ${item.id}${hints ? ' with hints' : ''}`}</T></P>;
  },
}));

import TestOut from '../../src/app/testout/[id]';
import { getStages } from '../../src/content/course';
import { loadProgress } from '../../src/state/progress';

const Stub = () => <Text>stub</Text>;
const unit = getStages('cantonese')[1].units[0];
const calibrate = () => AsyncStorage.setItem('profile.cantonese', JSON.stringify({ centerHz: 180, stPerChao: 2.2, calibrated: true }));
beforeEach(async () => { await AsyncStorage.clear(); mockOutcomeFor = () => 'correct'; mockTonesOnly = false; });

async function answerAll(view: Awaited<ReturnType<typeof renderRouter>>) {
  for (let i = 0; i < unit.items.length; i++) {
    await fireEvent.press(await view.findByText(/^answer /));
    await fireEvent.press(await view.findByText('Continue'));
  }
}

test('each word once, from the English; all right marks the unit done', async () => {
  await calibrate();
  const view = await renderRouter({ 'testout/[id]': TestOut, index: Stub, 'unit/[id]': Stub }, { initialUrl: `/testout/${unit.id}` });
  expect(await view.findByText(`answer recall ${unit.items[0].id}`)).toBeTruthy();
  await answerAll(view);
  expect(await view.findByText(/Lesson marked done/)).toBeTruthy();
  expect((await loadProgress('cantonese')).fastTracked).toContain(unit.id);
});

test('one miss: the unit stays to do, and the missed word is shown', async () => {
  await calibrate();
  const missed = unit.items[2];
  mockOutcomeFor = (id) => (id === missed.id ? 'wrong' : 'correct');
  const view = await renderRouter({ 'testout/[id]': TestOut, index: Stub, 'unit/[id]': Stub }, { initialUrl: `/testout/${unit.id}` });
  await answerAll(view);
  expect(await view.findByText(new RegExp(missed.text))).toBeTruthy();
  expect(view.getByText('Do the lesson')).toBeTruthy();
  expect((await loadProgress('cantonese')).fastTracked).not.toContain(unit.id);
});

test('tones-only passes (no sound check) do not test you out', async () => {
  await calibrate();
  mockTonesOnly = true;
  const view = await renderRouter({ 'testout/[id]': TestOut, index: Stub, 'unit/[id]': Stub }, { initialUrl: `/testout/${unit.id}` });
  await answerAll(view);
  expect(await view.findByText(/Settings → Ready for offline/)).toBeTruthy();
  expect((await loadProgress('cantonese')).fastTracked).not.toContain(unit.id);
});

test('asks to calibrate first', async () => {
  const view = await renderRouter({ 'testout/[id]': TestOut, calibrate: Stub }, { initialUrl: `/testout/${unit.id}` });
  expect(await view.findByText(/Calibrate your Cantonese voice first/)).toBeTruthy();
});

test('Mandarin units have no test-out', async () => {
  const m = getStages('mandarin')[1].units[0];
  const view = await renderRouter({ 'testout/[id]': TestOut }, { initialUrl: `/testout/${m.id}` });
  expect(await view.findByText(/Test-out is for Cantonese/)).toBeTruthy();
});
