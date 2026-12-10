let mockOffline: Record<string, boolean> | null = { 'zh-CN': true, 'zh-HK': false };
jest.mock('../../modules/sheng-ocr', () => ({
  speechWorksOffline: (l: string) => (mockOffline ? mockOffline[l] ?? false : null),
}));
jest.mock('../../src/speech/voice', () => ({
  installedVoices: async () => ({ mandarin: { name: 'Tingting' }, cantonese: null }),
}));
const mockInstalled = jest.fn(async (_f: string, to: string) => (to === 'zh-Hans' ? true : false));
jest.mock('../../src/lookup/translate', () => ({
  translationInstalled: (f: string, t: string) => mockInstalled(f, t),
  cantoneseCode: async () => null,
}));

import { offlineReadiness } from '../../src/offline/readiness';

test('per language: voice, sound checking and sentence translation, each ready or not', async () => {
  const r = await offlineReadiness();
  expect(r.mandarin).toEqual({ voice: 'Tingting', sounds: true, translation: true });
  expect(r.cantonese).toEqual({ voice: null, sounds: false, translation: false });
  expect(mockInstalled).toHaveBeenCalledWith('en', 'zh-Hant'); // Cantonese falls back to written Chinese
});

test('an older build can’t tell about offline sound checking: unknown, not "no"', async () => {
  mockOffline = null;
  const r = await offlineReadiness();
  expect(r.mandarin.sounds).toBeNull();
});
