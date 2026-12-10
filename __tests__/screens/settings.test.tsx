import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';

let mockVoices: Record<string, { name: string } | null> = { mandarin: { name: 'Tingting' }, cantonese: null };
jest.mock('../../src/speech/voice', () => ({
  ...jest.requireActual('../../src/speech/voice'),
  installedVoices: async () => mockVoices,
}));

import Settings from '../../src/app/(tabs)/settings';
import Credits from '../../src/app/credits';

const Stub = () => <Text>stub</Text>;
const routes = { settings: Settings, diagnostics: Stub, calibrate: Stub, credits: Credits };
beforeEach(() => { void AsyncStorage.clear(); mockVoices = { mandarin: { name: 'Tingting' }, cantonese: null }; });

test('shows which languages are calibrated, with a way to (re)do each', async () => {
  await AsyncStorage.setItem('profile.mandarin', JSON.stringify({ any: 1 }));
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  expect(await view.findByText('✓ Calibrated')).toBeTruthy();
  expect(view.getByText('Not calibrated yet')).toBeTruthy();
  expect(view.getByLabelText('Calibrate Cantonese')).toBeTruthy();
  expect(view.getByLabelText('Calibrate Mandarin again')).toBeTruthy();
});

test('shows which iPhone voices are installed, and how to add a missing one', async () => {
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  expect(await view.findByText('✓ Tingting')).toBeTruthy();
  expect(view.getByText(/✗ Missing/)).toBeTruthy();
  expect(view.queryByText(/Chinese \(Hong Kong\)/)).toBeNull();
  await fireEvent.press(view.getByText('How to add it ›'));
  expect(view.getByText(/Chinese \(Hong Kong\)/)).toBeTruthy();
});

test('says when this copy stops working, as a date', async () => {
  await AsyncStorage.setItem('install.info', JSON.stringify({
    installedAt: new Date().toISOString(), embeddedId: 'b1', expiresAt: '2030-01-14T19:44:00Z',
  }));
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  expect(await view.findByText(/Works until .*Jan/)).toBeTruthy();
});

test('Report a problem opens Diagnostics; credits live on their own page', async () => {
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  expect(await view.findByText('Report a problem ›')).toBeTruthy();
  expect(view.queryByText(/CC-CEDICT/)).toBeNull();
  await fireEvent.press(view.getByText('About & credits ›'));
  expect(await view.findByText(/CC-CEDICT/)).toBeTruthy();
});
