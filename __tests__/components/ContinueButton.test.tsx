import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('../../src/components/SpeakPanel', () => ({}));

import { ContinueButton } from '../../src/components/ContinueButton';
import { beginPlaying, endPlaying, MIC } from '../../src/speech/nowPlaying';

test('Skip can’t be tapped by accident while the microphone records: the answer would be lost', async () => {
  const onContinue = jest.fn();
  const view = await render(<ContinueButton answer={null} onContinue={onContinue} />);
  await act(async () => beginPlaying(MIC));
  await fireEvent.press(view.getByText('Skip'));
  expect(onContinue).not.toHaveBeenCalled();
  await act(async () => endPlaying(MIC));
  await fireEvent.press(view.getByText('Skip'));
  expect(onContinue).toHaveBeenCalledWith({ outcome: 'wrong', tonesOnly: false });
});
