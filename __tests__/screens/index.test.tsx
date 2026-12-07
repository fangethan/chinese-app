import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PracticeList from '../../src/app/index';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

beforeEach(() => AsyncStorage.clear());

test('home screen renders the calibrate banner without crashing', async () => {
  const view = await renderRouter({ index: PracticeList, calibrate: () => null }, { initialUrl: '/' });
  expect(await view.findByText('Calibrate your voice')).toBeTruthy();
});
