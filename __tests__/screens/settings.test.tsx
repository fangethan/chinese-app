import { Text } from 'react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Settings from '../../src/app/(tabs)/settings';

const Stub = () => <Text>stub</Text>;
beforeEach(() => AsyncStorage.clear());

test('Settings links to Diagnostics', async () => {
  const view = await renderRouter({ settings: Settings, diagnostics: Stub, calibrate: Stub }, { initialUrl: '/settings' });
  expect(await view.findByText('Diagnostics')).toBeTruthy();
});

test('shows when this copy was installed and how long until it must be reinstalled', async () => {
  const installedAt = new Date(Date.now() - 5 * 86400000).toISOString();
  await AsyncStorage.setItem('install.info', JSON.stringify({ installedAt, embeddedId: 'b1' }));
  const view = await renderRouter({ settings: Settings, diagnostics: Stub, calibrate: Stub }, { initialUrl: '/settings' });
  expect(await view.findByText(/Installed 5 days ago · reinstall within 2 days/)).toBeTruthy();
});
