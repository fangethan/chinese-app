const mockRecognize = jest.fn();
jest.mock('../../modules/sheng-ocr', () => ({ recognizeChinese: (...a: unknown[]) => mockRecognize(...a) }));
const mockCamera = jest.fn();
const mockLibrary = jest.fn();
const mockCamPerm = jest.fn();
jest.mock('expo-image-picker', () => ({
  launchCameraAsync: (...a: unknown[]) => mockCamera(...a),
  launchImageLibraryAsync: (...a: unknown[]) => mockLibrary(...a),
  requestCameraPermissionsAsync: (...a: unknown[]) => mockCamPerm(...a),
}));

import { readChineseLines, pickPhoto } from '../../src/lookup/ocr';

beforeEach(() => jest.clearAllMocks());

test('keeps only lines with Chinese characters, trimmed', async () => {
  mockRecognize.mockResolvedValue(['  皮蛋瘦肉粥 $38 ', 'MENU', '', '叉燒飯']);
  expect(await readChineseLines('file:///p.jpg')).toEqual(['皮蛋瘦肉粥 $38', '叉燒飯']);
});

test('recognition failure gives no lines, not a crash', async () => {
  mockRecognize.mockRejectedValue(new Error('bad image'));
  expect(await readChineseLines('file:///p.jpg')).toEqual([]);
});

test('camera asks permission; cancelled or denied gives null', async () => {
  mockCamPerm.mockResolvedValue({ granted: true });
  mockCamera.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cam.jpg' }] });
  expect(await pickPhoto('camera')).toBe('file:///cam.jpg');
  mockCamera.mockResolvedValue({ canceled: true, assets: null });
  expect(await pickPhoto('camera')).toBeNull();
  mockCamPerm.mockResolvedValue({ granted: false });
  expect(await pickPhoto('camera')).toBe('denied');
  mockCamera.mockRejectedValue(new Error('no camera on this device'));
  mockCamPerm.mockResolvedValue({ granted: true });
  expect(await pickPhoto('camera')).toBeNull();
  mockLibrary.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///lib.jpg' }] });
  expect(await pickPhoto('library')).toBe('file:///lib.jpg');
});
