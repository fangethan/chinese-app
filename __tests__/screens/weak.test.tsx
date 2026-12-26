import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../../src/components/SpeakPanel', () => ({}));

import WeakSpotDrill from '../../src/app/weak/[lang]';

test('with nothing to practise, it says so under its own title', async () => {
  const view = await renderRouter({ _layout: () => <Stack />, 'weak/[lang]': WeakSpotDrill }, { initialUrl: '/weak/mandarin' });
  expect(await view.findByText(/No weak spots/)).toBeTruthy();
  expect(JSON.stringify(view.toJSON())).toContain('"title":"Weak spots"');
});
