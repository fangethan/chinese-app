import { Platform } from 'react-native';

const mockAvailability = jest.fn();
const mockTranslate = jest.fn();
const mockSupported = jest.fn();
const mockPrepare = jest.fn();
jest.mock('expo-translate-text', () => ({
  onGetLanguageAvailability: (...a: unknown[]) => mockAvailability(...a),
  onTranslateTask: (...a: unknown[]) => mockTranslate(...a),
  onGetSupportedLanguages: (...a: unknown[]) => mockSupported(...a),
  onPrepareTranslation: (...a: unknown[]) => mockPrepare(...a),
}));

import { translate, prepareTranslation, prepareTranslations, cantoneseCode } from '../../src/lookup/translate';

const setIOS = (v: string) => Object.defineProperty(Platform, 'Version', { get: () => v, configurable: true });
beforeEach(() => { jest.clearAllMocks(); setIOS('27.1'); });

test('installed language pair: translates on the device', async () => {
  mockAvailability.mockResolvedValue('installed');
  mockTranslate.mockResolvedValue({ translatedTexts: '我想喝粥', sourceLanguage: 'en', targetLanguage: 'zh-Hans' });
  expect(await translate('I want porridge', 'en', 'zh-Hans')).toEqual({ ok: true, text: '我想喝粥' });
  expect(mockTranslate).toHaveBeenCalledWith(expect.objectContaining({ input: 'I want porridge', sourceLangCode: 'en', targetLangCode: 'zh-Hans' }));
});

test('model not downloaded yet: says so (the page offers a download button)', async () => {
  mockAvailability.mockResolvedValue('supported');
  expect(await translate('hi', 'en', 'zh-Hans')).toEqual({ ok: false, reason: 'needs-download' });
  expect(mockTranslate).not.toHaveBeenCalled();
});

test('unsupported pair, old iOS, and errors', async () => {
  mockAvailability.mockResolvedValue('unsupported');
  expect(await translate('hi', 'en', 'zh-Hans')).toEqual({ ok: false, reason: 'unavailable' });
  setIOS('17.5');
  expect(await translate('hi', 'en', 'zh-Hans')).toEqual({ ok: false, reason: 'unsupported-ios' });
  setIOS('27.1');
  mockAvailability.mockResolvedValue('installed');
  mockTranslate.mockRejectedValue(new Error('Offline models not available'));
  expect(await translate('hi', 'en', 'zh-Hans')).toEqual({ ok: false, reason: 'error' });
});

test('prepare asks iOS to download the language', async () => {
  mockPrepare.mockResolvedValue({ status: 'prepared' });
  expect(await prepareTranslation('en', 'zh-Hans')).toBe(true);
  mockPrepare.mockResolvedValue({ status: 'cancelled' });
  expect(await prepareTranslation('en', 'zh-Hans')).toBe(false);
});

test('preparing several languages asks iOS for each in turn, and is ok only if all worked', async () => {
  mockPrepare.mockResolvedValueOnce({ status: 'cancelled' }).mockResolvedValueOnce({ status: 'prepared' });
  expect(await prepareTranslations([['en', 'zh-Hans'], ['en', 'yue']])).toBe(false);
  expect(mockPrepare).toHaveBeenCalledTimes(2); // a cancelled first one doesn't skip the second
  mockPrepare.mockResolvedValue({ status: 'prepared' });
  expect(await prepareTranslations([['en', 'zh-Hans'], ['en', 'yue']])).toBe(true);
});

test('Cantonese translation is used only if the framework lists it', async () => {
  mockSupported.mockResolvedValue(['en', 'zh-Hans', 'zh-Hant', 'yue-Hant']);
  expect(await cantoneseCode()).toBe('yue-Hant');
  mockSupported.mockResolvedValue(['en', 'zh-Hans', 'zh-Hant']);
  expect(await cantoneseCode()).toBeNull();
  mockSupported.mockRejectedValue(new Error('x'));
  expect(await cantoneseCode()).toBeNull();
});
