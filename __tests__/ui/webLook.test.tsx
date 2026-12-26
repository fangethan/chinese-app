import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { WebBack, webHeader } from '../../src/ui/webLook';

const phone = { width: 390 };

test('the back button names the last screen and goes back', async () => {
  const back = jest.spyOn(router, 'back').mockImplementation(() => {});
  await render(<WebBack canGoBack label="HoneyTalk" titleLayout={{ width: 77 }} screenLayout={phone} />);
  expect(screen.getByText('HoneyTalk')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back to HoneyTalk'));
  expect(back).toHaveBeenCalledTimes(1);
  back.mockRestore();
});

test('beside a long title only the arrow is left', async () => {
  await render(<WebBack canGoBack label="Greetings" titleLayout={{ width: 200 }} screenLayout={phone} />);
  expect(screen.queryByText('Greetings')).toBeNull();
  expect(screen.getByLabelText('Back to Greetings')).toBeTruthy();
});

test('no back button on the first screen', async () => {
  await render(<WebBack canGoBack={false} />);
  expect(screen.queryByRole('button')).toBeNull();
});

test('the iPhone app keeps iOS’s own top bar', () => {
  expect(webHeader).toEqual({ options: {}, back: {}, bar: undefined, backBar: undefined, button: undefined });
});
