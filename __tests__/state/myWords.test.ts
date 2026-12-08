import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadMyWords, toggleMyWord } from '../../src/state/myWords';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
beforeEach(() => AsyncStorage.clear());

const w = (simplified: string) => ({ simplified, traditional: simplified, pinyin: 'x1', jyutping: 'x1', english: 'x' });

test('save and unsave', async () => {
  await toggleMyWord(w('粥'));
  expect((await loadMyWords()).map((x) => x.simplified)).toEqual(['粥']);
  await toggleMyWord(w('粥'));
  expect(await loadMyWords()).toEqual([]);
});

test('two quick saves both stick', async () => {
  await Promise.all([toggleMyWord(w('粥')), toggleMyWord(w('茶'))]);
  expect((await loadMyWords()).map((x) => x.simplified).sort()).toEqual(['粥', '茶'].sort());
});
