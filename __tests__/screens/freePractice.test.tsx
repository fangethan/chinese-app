import { renderRouter } from 'expo-router/testing-library';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import FreePractice from '../../src/app/practice/index';

test('a word is written the way it is said, as on every other screen: 你好 is ní hǎo', async () => {
  const view = await renderRouter({ 'practice/index': FreePractice }, { initialUrl: '/practice' });
  expect(await view.findByText('你好')).toBeTruthy();
  expect(view.getByText('ní hǎo')).toBeTruthy();
});
