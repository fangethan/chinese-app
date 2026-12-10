import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAppearance, loadAppearance, setAppearance } from '../../src/state/appearance';

const set = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
beforeEach(async () => { set.mockClear(); await AsyncStorage.clear(); });

test('Dark and Light override the phone’s setting; System hands it back', async () => {
  await setAppearance('dark');
  expect(set).toHaveBeenLastCalledWith('dark');
  expect(getAppearance()).toBe('dark');
  await setAppearance('system');
  expect(set).toHaveBeenLastCalledWith('unspecified');
});

test('the choice is remembered and applied at the next start', async () => {
  await setAppearance('light');
  set.mockClear();
  await loadAppearance();
  expect(set).toHaveBeenLastCalledWith('light');
});

test('nothing stored (or junk) means follow the phone', async () => {
  await AsyncStorage.setItem('ui.appearance', 'purple');
  await loadAppearance();
  expect(getAppearance()).toBe('system');
});
