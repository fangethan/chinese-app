import { Platform, Text } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';

type R = { voice: string | null; sounds: boolean | null; translation: boolean | null };
let mockReady: Record<string, R> = {
  mandarin: { voice: 'Tingting', sounds: true, translation: true },
  cantonese: { voice: null, sounds: false, translation: false },
};
jest.mock('../../src/offline/readiness', () => ({
  offlineReadiness: async () => mockReady,
  translationTarget: async (l: string) => (l === 'mandarin' ? 'zh-Hans' : 'zh-Hant'),
}));
let mockDownload: (onProgress: (p: number) => void) => Promise<void>;
jest.mock('../../src/offline/wordCheck', () => ({ downloadWordCheck: (f: (p: number) => void) => mockDownload(f) }));
let mockTencentReady = false;
let mockGetTencent: (onProgress: (p: number) => void) => Promise<void> = async () => {};
jest.mock('../../src/lookup/tencent', () => ({
  tencentReady: () => mockTencentReady,
  downloadTencent: (f: (p: number) => void) => mockGetTencent(f),
  deleteTencent: () => { mockTencentReady = false; },
}));
const mockPrepare = jest.fn(async (..._a: unknown[]) => true);
jest.mock('../../src/lookup/translate', () => ({
  prepareTranslation: (...a: unknown[]) => mockPrepare(...a),
  cantoneseCode: async () => null,
}));

import Settings from '../../src/app/(tabs)/settings';
import Credits from '../../src/app/credits';

const Stub = () => <Text>stub</Text>;
const routes = { settings: Settings, diagnostics: Stub, calibrate: Stub, credits: Credits };
beforeEach(() => {
  void AsyncStorage.clear();
  mockReady = {
    mandarin: { voice: 'Tingting', sounds: true, translation: true },
    cantonese: { voice: null, sounds: false, translation: false },
  };
  mockTencentReady = false;
});

test('shows which languages are calibrated, with a way to (re)do each', async () => {
  await AsyncStorage.setItem('profile.mandarin', JSON.stringify({ any: 1 }));
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  expect(await view.findByText('✓ Calibrated')).toBeTruthy();
  expect(view.getByText('Not calibrated yet')).toBeTruthy();
  expect(view.getByLabelText('Calibrate Cantonese')).toBeTruthy();
  expect(view.getByLabelText('Calibrate Mandarin again')).toBeTruthy();
});

test('Ready for offline: what works on a plane, per language, with how to fix what doesn’t', async () => {
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  expect(await view.findByText('✓ Voice: Tingting')).toBeTruthy();
  expect(view.getByText('✓ Sound checking')).toBeTruthy();
  expect(view.getByText('✓ Sentence translation')).toBeTruthy();
  expect(view.getByText('✗ Voice')).toBeTruthy();
  expect(view.getByText('✗ Sound checking (tones still checked)')).toBeTruthy();
  expect(view.getByText('✗ Sentence translation')).toBeTruthy();
  await fireEvent.press(view.getByLabelText('How to add a Cantonese voice'));
  expect(view.getByText(/Chinese \(Hong Kong\)/)).toBeTruthy();
  await fireEvent.press(view.getByLabelText('How to get Cantonese sound checking offline'));
  expect(view.getByText(/Dictation/)).toBeTruthy();
  await fireEvent.press(view.getByLabelText('Download Cantonese translation'));
  expect(mockPrepare).toHaveBeenCalledWith('en', 'zh-Hant');
});

test('Tencent’s translator covers sentences in both languages, whatever Apple has downloaded', async () => {
  mockTencentReady = true;
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  expect(await view.findAllByText('✓ Sentence translation')).toHaveLength(2);
  expect(view.queryByText('✗ Sentence translation')).toBeNull();
});

test('sound checking that this build can’t confirm asks for a reinstall instead of guessing', async () => {
  mockReady.mandarin.sounds = null;
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  expect(await view.findByText(/\? Sound checking: reinstall HoneyTalk from your Mac to check/)).toBeTruthy();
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
  expect((await view.findAllByText(/CC-CEDICT/)).length).toBeGreaterThan(0);
  expect(view.getByText(/CC-Canto/)).toBeTruthy();
  expect(view.getByText(/Tatoeba.*CC BY 2\.0 FR/)).toBeTruthy(); // course sentences are checked against it
});

test('Appearance: pick System, Light or Dark', async () => {
  const { Appearance } = require('react-native');
  const set = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  await fireEvent.press(await view.findByLabelText('Appearance: Dark'));
  expect(set).toHaveBeenLastCalledWith('dark');
  expect(view.getByLabelText('Appearance: Dark').props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(view.getByLabelText('Appearance: System'));
  expect(set).toHaveBeenLastCalledWith('unspecified');
  expect(view.getByLabelText('Appearance: System').props.accessibilityRole).toBe('radio');
  set.mockRestore();
});

test('web version: says when this copy was updated, so you can tell it has arrived', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'web' as typeof Platform.OS);
  process.env.EXPO_PUBLIC_BUILT_AT = '2026-12-27T04:10:00Z';
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  expect(await view.findByText(/^✓ Web version · .*2026/)).toBeTruthy();
  delete process.env.EXPO_PUBLIC_BUILT_AT;
  os.restore();
});

test('web version: the word check downloads with its progress, and a stopped download can be tried again', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'web' as typeof Platform.OS);
  mockReady.mandarin.sounds = false;
  let fail: (e: Error) => void = () => {};
  mockDownload = (onProgress) => new Promise((_, reject) => { onProgress(40); fail = reject; });
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  await fireEvent.press(await view.findByText(/^Download sound checking/));
  expect(view.getByText(/Downloading: 40%/)).toBeTruthy();
  await act(async () => fail(new Error('offline')));
  expect(view.getByText(/The download stopped/)).toBeTruthy();

  mockDownload = async () => { mockReady = { ...mockReady, mandarin: { ...mockReady.mandarin, sounds: true } }; };
  await fireEvent.press(view.getByText(/^Download sound checking/));
  expect(view.queryByText(/^Download sound checking/)).toBeNull();
  os.restore();
});

test('progress pasted from another copy replaces this one; anything else is refused', async () => {
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  await fireEvent.press(await view.findByText('Paste progress'));
  await fireEvent.changeText(view.getByLabelText('Progress to paste'), 'hello');
  await fireEvent.press(view.getByText('Replace progress here'));
  expect(view.getByText(/isn’t a complete HoneyTalk copy/)).toBeTruthy();
  await fireEvent.changeText(view.getByLabelText('Progress to paste'), '{"app":"HoneyTalk progress","data":{"mywords":"[]"}}');
  await fireEvent.press(view.getByText('Replace progress here'));
  expect(view.getByText(/Your progress is here now/)).toBeTruthy();
  expect(await AsyncStorage.getItem('mywords')).toBe('[]');
});

test('the sentence translator: says when there’s no room, then downloads, and can be deleted', async () => {
  const label = 'Download (1.35 GB, use Wi-Fi)';
  mockGetTencent = async () => { throw new Error('no-space'); };
  const view = await renderRouter(routes, { initialUrl: '/settings' });
  await fireEvent.press(await view.findByText(label));
  expect(await view.findByText(/Not enough space/)).toBeTruthy();
  let finish = () => {};
  mockGetTencent = (onProgress) => { onProgress(42); return new Promise((r) => { finish = r; }); };
  await fireEvent.press(view.getByText(label));
  expect(await view.findByText('Downloading: 42%')).toBeTruthy();
  await act(async () => finish());
  expect(await view.findByText('✓ Downloaded')).toBeTruthy();
  await fireEvent.press(view.getByLabelText('Delete the sentence translator'));
  expect(view.getByText(label)).toBeTruthy();
});
