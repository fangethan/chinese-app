import { fireEvent, render } from '@testing-library/react-native';

const mockLog = jest.fn();
jest.mock('../../src/diagnostics/log', () => ({ logEvent: (...a: unknown[]) => mockLog(...a), flushLog: async () => {} }));

import { CrashScreen } from '../../src/diagnostics/CrashScreen';

test('a crash shows a calm message, is recorded, and Try again recovers', async () => {
  const retry = jest.fn(async () => {});
  const view = await render(<CrashScreen error={new Error('Cannot read x of undefined')} retry={retry} />);
  expect(view.getByText(/Something went wrong/)).toBeTruthy();
  expect(mockLog).toHaveBeenCalledWith('crash', expect.objectContaining({ message: 'Cannot read x of undefined' }));
  await fireEvent.press(view.getByText('Try again'));
  expect(retry).toHaveBeenCalled();
});
