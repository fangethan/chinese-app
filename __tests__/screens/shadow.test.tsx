import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockStop = jest.fn();
jest.mock('../../src/speech/voice', () => ({
  speakModel: jest.fn(async () => {}), stopSpeaking: () => mockStop(), VoiceUnavailable: class extends Error {},
}));
jest.mock('../../src/components/SpeakPanel', () => ({
  SpeakPanel: ({ item, mode }: any) => {
    const { Text: T } = require('react-native');
    return <T>{`panel ${mode} ${item.text}`}</T>;
  },
}));

import ShadowScreen from '../../src/app/shadow/[lang]';
import { getStages } from '../../src/content/course';

const Stub = () => <Text>home</Text>;
const unit = getStages('mandarin')[1].units[0];
beforeEach(async () => { await AsyncStorage.clear(); mockStop.mockClear(); });
const open = () => renderRouter({ 'shadow/[lang]': ShadowScreen, index: Stub }, { initialUrl: '/shadow/mandarin' });

test('nothing learned yet: says to finish a lesson first', async () => {
  const view = await open();
  expect(await view.findByText(/Finish a lesson first/)).toBeTruthy();
});

test('shadows learned lines one by one; Next and Previous move, and stop the voice', async () => {
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [unit.id] }));
  const view = await open();
  const first = unit.phrases[0].text;
  expect(await view.findByText(`panel shadow ${first}`)).toBeTruthy();
  const total = view.getByText(/^1 \/ \d+$/).props.children.join('').split(' / ')[1];
  await fireEvent.press(view.getByText('Next ▶'));
  expect(view.getByText(`2 / ${total}`)).toBeTruthy();
  expect(mockStop).toHaveBeenCalled();
  await fireEvent.press(view.getByText('◀ Previous'));
  expect(view.getByText(`panel shadow ${first}`)).toBeTruthy();
});

test('Shuffle keeps the same number of lines and starts again from the first', async () => {
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [unit.id] }));
  const view = await open();
  await view.findByText(/^1 \/ /);
  const before = view.getByText(/^1 \/ \d+$/).props.children.join('');
  await fireEvent.press(view.getByText('Next ▶'));
  await fireEvent.press(view.getByText('Shuffle'));
  expect(view.getByText(before)).toBeTruthy();
});
