import { useState } from 'react';
import { Text } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../../src/app/(tabs)/lookup', () => {
  const { Text: T } = require('react-native');
  return { __esModule: true, default: () => <T>search page</T> };
});

import RootLayout, { unstable_settings } from '../../src/app/_layout';
import TabsLayout from '../../src/app/(tabs)/_layout';
import Lookup from '../../src/app/(tabs)/lookup';
import LookItUp from '../../src/app/look-it-up';

/** A stage test, say: how far you got is only on this screen. */
function StageTest() {
  const [n, setN] = useState(1);
  return <Text onPress={() => setN(n + 1)}>{`question ${n}`}</Text>;
}
const Stub = () => <Text>tab</Text>;

const APP = {
  _layout: { default: RootLayout, unstable_settings }, '(tabs)/_layout': TabsLayout, '(tabs)/index': Stub, '(tabs)/drills': Stub, '(tabs)/lookup': Lookup,
  '(tabs)/settings': Stub, 'look-it-up': LookItUp, 'test/[lang]/[stage]': StageTest,
};

test('🔍 in the middle of a test opens Look it up, and Back returns to the same question', async () => {
  const view = await renderRouter(APP, { initialUrl: '/' });
  await act(async () => router.push('/test/mandarin/1'));
  await fireEvent.press(await view.findByText('question 1'));
  await fireEvent.press((await view.findAllByLabelText('Look it up')).at(-1)!);
  expect(await view.findByText('search page')).toBeTruthy();
  await act(async () => router.back());
  expect(view).toHavePathname('/test/mandarin/1');
  expect(await view.findByText('question 2')).toBeTruthy();
});

test('a page that is still loading its name shows no title, never its file name', async () => {
  const view = await renderRouter({ _layout: RootLayout, 'test/[lang]/[stage]': StageTest }, { initialUrl: '/test/mandarin/1' });
  await view.findByText('question 1');
  expect(JSON.stringify(view.toJSON())).not.toContain('"title":"test/[lang]/[stage]"');
});

test('a page opened by itself still has a way back to Home (iOS reloads the web app where it was)', async () => {
  const view = await renderRouter(APP, { initialUrl: '/test/mandarin/1' });
  await view.findByText('question 1');
  expect(router.canGoBack()).toBe(true);
  await act(async () => router.back());
  expect(view).toHavePathname('/');
});
