import { act, fireEvent, render } from '@testing-library/react-native';
import { View } from 'react-native';

const mockStop = jest.fn();
jest.mock('../../src/speech/voice', () => ({ stopSpeaking: () => mockStop() }));
jest.mock('../../src/audio/play', () => ({ stopPlayback: jest.fn() }));

import { AudioButton } from '../../src/ui/AudioButton';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
}

test('tapping shows it is playing straight away (■), and it goes back when the audio ends', async () => {
  const d = deferred();
  const view = await render(<AudioButton label="▶ Mandarin" accessibilityLabel="Say it in Mandarin" play={() => d.promise} />);
  await fireEvent.press(view.getByLabelText('Say it in Mandarin'));
  expect(view.getByText('■ Mandarin')).toBeTruthy();
  expect(view.getByLabelText('Stop')).toBeTruthy();
  await act(async () => { d.resolve(); await d.promise; });
  expect(view.getByText('▶ Mandarin')).toBeTruthy();
});

test('tapping while it plays stops it', async () => {
  const view = await render(<AudioButton label="🐢 Slow" play={() => new Promise(() => {})} />);
  await fireEvent.press(view.getByText('🐢 Slow'));
  mockStop.mockClear();
  await fireEvent.press(view.getByText('■ Slow'));
  expect(mockStop).toHaveBeenCalled();
  expect(view.getByText('🐢 Slow')).toBeTruthy();
});

test('starting another audio button resets the first: one plays at a time', async () => {
  const view = await render(
    <View>
      <AudioButton label="▶ Mandarin" play={() => new Promise(() => {})} />
      <AudioButton label="▶ Cantonese" play={() => new Promise(() => {})} />
    </View>,
  );
  await fireEvent.press(view.getByText('▶ Mandarin'));
  await fireEvent.press(view.getByText('▶ Cantonese'));
  expect(view.getByText('▶ Mandarin')).toBeTruthy();
  expect(view.getByText('■ Cantonese')).toBeTruthy();
});
