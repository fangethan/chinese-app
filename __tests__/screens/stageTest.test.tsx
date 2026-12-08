import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../../src/components/ExerciseRun', () => ({
  ExerciseRun: ({ exercises, findItem, onFinish }: any) => {
    const { Pressable: P, Text: T } = require('react-native');
    const last = exercises[exercises.length - 1];
    return (
      <>
        <T>{`last:${last.kind}:${findItem(last.itemId)?.text ?? 'missing'}`}</T>
        <P onPress={() => onFinish(exercises.map((exercise: any) => ({ exercise, outcome: 'correct', tonesOnly: false })))}><T>finish all correct</T></P>
      </>
    );
  },
  MAX_RETRIES: 3,
}));

import StageTest from '../../src/app/test/[lang]/[stage]';

test('passing Stage 0 opens Stage 1', async () => {
  const view = await renderRouter({ 'test/[lang]/[stage]': StageTest, index: () => <Text>home</Text> }, { initialUrl: '/test/mandarin/0' });
  await fireEvent.press(await view.findByText('finish all correct'));
  expect(await view.findByText('100%')).toBeTruthy();
  expect(view.getByText(/Stage 1 is open/)).toBeTruthy();
});

test('passing the last built stage says what is next without claiming an unbuilt stage is open', async () => {
  const view = await renderRouter({ 'test/[lang]/[stage]': StageTest, index: () => <Text>home</Text> }, { initialUrl: '/test/cantonese/1' });
  await fireEvent.press(await view.findByText('finish all correct'));
  expect(await view.findByText('100%')).toBeTruthy();
  expect(view.getByText(/Stage 2 is coming next/)).toBeTruthy();
  expect(view.queryByText(/Stage 2 is open/)).toBeNull();
});

test('the Stage 1 test ends with your introduction, said from memory', async () => {
  const view = await renderRouter({ 'test/[lang]/[stage]': StageTest, index: () => <Text>home</Text> }, { initialUrl: '/test/mandarin/1' });
  expect(await view.findByText('last:recall:我也很高兴认识你')).toBeTruthy();
});
