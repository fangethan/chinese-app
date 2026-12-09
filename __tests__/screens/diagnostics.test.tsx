import { Share, Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';

import DiagnosticsScreen from '../../src/app/diagnostics';
import { clearLog, flushLog, loadLog, logEvent } from '../../src/diagnostics/log';

const Stub = () => <Text>back</Text>;
beforeEach(async () => { await AsyncStorage.clear(); await clearLog(); });

test('shows the summary and what dictation heard instead; Share sends the report; Clear empties it', async () => {
  logEvent('speech', { lang: 'mandarin', expected: '四', heard: '是', ok: true, outcome: 'wrong' });
  logEvent('speech', { lang: 'mandarin', expected: '你好', heard: '你好', ok: true, outcome: 'correct' });
  logEvent('voice', { lang: 'cantonese', error: 'VoiceDidNotStart' });
  await flushLog();
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
  const view = await renderRouter({ diagnostics: DiagnosticsScreen, index: Stub }, { initialUrl: '/diagnostics' });
  expect(await view.findByText('2 speech checks')).toBeTruthy();
  expect(view.getByText('四 → heard 是')).toBeTruthy();
  await fireEvent.press(view.getByText('Share report'));
  expect(share).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('四 → heard 是') }));
  await fireEvent.press(view.getByText('Clear'));
  expect(await view.findByText('0 speech checks')).toBeTruthy();
  expect(await loadLog()).toEqual([]);
});
