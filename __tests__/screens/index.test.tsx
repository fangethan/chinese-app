import { Text } from 'react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Home from '../../src/app/index';
import { getStages } from '../../src/content/course';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

beforeEach(() => AsyncStorage.clear());
const Stub = () => <Text>stub</Text>;
const routes = { index: Home, calibrate: Stub, 'practice/index': Stub, 'unit/[id]': Stub, settings: Stub };

test('home renders the calibrate banner without crashing', async () => {
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByText('Calibrate your voice')).toBeTruthy();
});

test('shows Stage 0 with the first unit open and the rest locked, plus Free practice', async () => {
  const units = getStages('mandarin')[0].units;
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByText(/Stage 0/)).toBeTruthy();
  expect(view.getByLabelText(`${units[0].title}, open`)).toBeTruthy();
  for (const u of units.slice(1)) expect(view.getByLabelText(`${u.title}, locked`)).toBeTruthy();
  expect(view.getByLabelText('Stage test, locked')).toBeTruthy();
  expect(view.getByText('Free practice')).toBeTruthy();
});

test('a finished unit shows as done and opens the next one', async () => {
  const units = getStages('mandarin')[0].units;
  await AsyncStorage.setItem('progress.mandarin', JSON.stringify({ doneUnits: [units[0].id] }));
  const view = await renderRouter(routes, { initialUrl: '/' });
  expect(await view.findByLabelText(`${units[0].title}, done`)).toBeTruthy();
  if (units[1]) expect(view.getByLabelText(`${units[1].title}, open`)).toBeTruthy();
});
