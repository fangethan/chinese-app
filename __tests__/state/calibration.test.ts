import { loadProfile, saveProfile } from '../../src/state/calibration';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store[k] ?? null),
      setItem: jest.fn(async (k: string, v: string) => { store[k] = v; }),
    },
  };
});

test('profile round-trips per language', async () => {
  expect(await loadProfile('cantonese')).toBeNull();
  await saveProfile('cantonese', { centerHz: 180, stPerChao: 3, calibrated: true });
  expect(await loadProfile('cantonese')).toEqual({ centerHz: 180, stPerChao: 3, calibrated: true });
  expect(await loadProfile('mandarin')).toBeNull();
});
