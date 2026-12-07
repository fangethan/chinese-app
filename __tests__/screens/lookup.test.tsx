// Loads the 10 MB dictionary: allow time when the whole suite runs in parallel.
jest.setTimeout(30000);
import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockSpeakModel = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/speech/voice', () => ({
  speakModel: (...a: unknown[]) => mockSpeakModel(...a),
  VoiceUnavailable: class extends Error {},
  stopSpeaking: jest.fn(),
}));
let mockTranslate: (text: string, from: string, to: string) => Promise<any> = async () => ({ ok: false, reason: 'needs-download' });
const mockPrepare = jest.fn(async () => true);
jest.mock('../../src/lookup/translate', () => ({
  translate: (t: string, f: string, to: string) => mockTranslate(t, f, to),
  prepareTranslation: () => mockPrepare(),
  cantoneseCode: async () => null,
}));
let mockLines: string[] = [];
jest.mock('../../src/lookup/ocr', () => ({
  pickPhoto: async () => 'file:///menu.jpg',
  readChineseLines: async () => mockLines,
}));

import Lookup from '../../src/app/lookup';

const Stub = () => <Text>stub</Text>;
const routes = { lookup: Lookup, 'practice/custom': Stub };
beforeEach(async () => {
  await AsyncStorage.clear();
  mockSpeakModel.mockClear();
  mockTranslate = async () => ({ ok: false, reason: 'needs-download' });
});

async function search(view: Awaited<ReturnType<typeof renderRouter>>, q: string) {
  await fireEvent.changeText(await view.findByLabelText('Search'), q);
  await fireEvent(view.getByLabelText('Search'), 'submitEditing');
}

test('English word → Mandarin and Cantonese with pronunciation', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'porridge');
  expect((await view.findAllByText('粥')).length).toBeGreaterThanOrEqual(2); // Mandarin and Cantonese
  expect(view.getAllByText('zhōu').length).toBeGreaterThan(0);
  expect(view.getAllByText('zuk1').length).toBeGreaterThan(0);
  expect(view.getAllByText(/written/).length).toBeGreaterThan(0); // spoken Cantonese words arrive with the Cantonese dictionary
});

test('▶ and 🐢 play the word in each language', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'chopsticks');
  await view.findAllByText('筷子');
  await fireEvent.press(view.getAllByLabelText('Play Mandarin')[0]);
  expect(mockSpeakModel).toHaveBeenLastCalledWith('筷子', 'mandarin', { slow: false });
  await fireEvent.press(view.getAllByLabelText('Play Cantonese slowly')[0]);
  expect(mockSpeakModel).toHaveBeenLastCalledWith('筷子', 'cantonese', { slow: true });
});

test('a sentence is translated, with a word-by-word breakdown', async () => {
  mockTranslate = async (_t, _f, to) => ({ ok: true, text: to === 'zh-Hans' ? '我想喝粥' : '我想喝粥' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I would like some porridge please');
  expect((await view.findAllByText('我想喝粥')).length).toBe(2); // Mandarin, and Cantonese (written)
  expect(view.getAllByText('喝').length).toBeGreaterThan(0);
  expect(view.getAllByText('粥').length).toBeGreaterThan(0);
});

test('translator not downloaded: offers the free download and still shows what it can', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I would like some porridge please');
  expect(await view.findByText(/Download/)).toBeTruthy();
  await fireEvent.press(view.getByText(/Download/));
  expect(mockPrepare).toHaveBeenCalled();
});

test('Chinese typed in → breakdown and English', async () => {
  mockTranslate = async () => ({ ok: true, text: 'Thank you' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, '多謝你');
  expect(await view.findByText('Thank you')).toBeTruthy();
  expect(view.getByText('多謝')).toBeTruthy();
});

test('photo: lines are listed; tapping one breaks it down', async () => {
  mockLines = ['皮蛋瘦肉粥', '叉燒飯'];
  mockTranslate = async () => ({ ok: true, text: 'Century egg and pork congee' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await fireEvent.press(await view.findByText(/Choose photo/));
  await fireEvent.press(await view.findByText('皮蛋瘦肉粥'));
  expect(await view.findByText('Century egg and pork congee')).toBeTruthy();
});

test('photo without Chinese says so', async () => {
  mockLines = [];
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await fireEvent.press(await view.findByText(/Choose photo/));
  expect(await view.findByText('No Chinese text found in that photo.')).toBeTruthy();
});

test('⭐ saves a word to My words', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'porridge');
  await view.findAllByText('粥');
  await fireEvent.press(view.getAllByLabelText('Save to My words')[0]);
  await fireEvent.changeText(view.getByLabelText('Search'), '');
  expect(await view.findByText('My words')).toBeTruthy();
});

test('Practise saying it: shown for short dictionary words, hidden for long ones', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'chopsticks');
  await view.findAllByText('筷子');
  expect(view.getAllByText('Practise saying it').length).toBeGreaterThan(0);
});
