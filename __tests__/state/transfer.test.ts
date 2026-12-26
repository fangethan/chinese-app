import AsyncStorage from '@react-native-async-storage/async-storage';
import { exportProgress, importProgress } from '../../src/state/transfer';

beforeEach(() => AsyncStorage.clear());

test('progress moves to another copy whole, replacing what was there, without the problem log', async () => {
  await AsyncStorage.multiSet([
    ['progress.mandarin', '{"done":["m1"]}'], ['review.cantonese', '[1]'], ['mywords', '[]'],
    ['ui.language', 'cantonese'], ['diagnostics.log', '[{"kind":"speech"}]'], ['install.info', '{}'],
  ]);
  const text = await exportProgress();
  expect(text).not.toMatch(/diagnostics|install/);

  await AsyncStorage.clear();
  await AsyncStorage.multiSet([['progress.cantonese', '{"done":["old"]}'], ['ui.appearance', 'dark']]);
  expect(await importProgress(`  ${text}\n`)).toBe(true);
  expect(await AsyncStorage.getItem('progress.mandarin')).toBe('{"done":["m1"]}');
  expect(await AsyncStorage.getItem('ui.language')).toBe('cantonese');
  expect(await AsyncStorage.getItem('progress.cantonese')).toBeNull();
  expect(await AsyncStorage.getItem('ui.appearance')).toBe('dark');
});

test.each([
  ['something else', 'hello'],
  ['a copy cut short', '{"app":"HoneyTalk progress","data":{"mywords":"[]"'],
  ['another app’s data', '{"app":"Other","data":{"mywords":"[]"}}'],
  ['damaged data', '{"app":"HoneyTalk progress","data":{"mywords":"[oops"}}'],
  ['nothing of ours', '{"app":"HoneyTalk progress","data":{"evil":"1"}}'],
])('%s changes nothing', async (_name, text) => {
  await AsyncStorage.setItem('mywords', '["kept"]');
  expect(await importProgress(text)).toBe(false);
  expect(await AsyncStorage.getAllKeys()).toEqual(['mywords']);
  expect(await AsyncStorage.getItem('mywords')).toBe('["kept"]');
});
