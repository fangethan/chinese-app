import { resetUncheckedWarningForTests, takeUncheckedWarning } from '../../src/feedback/uncheckedWarning';

test('warns once per session', () => {
  resetUncheckedWarningForTests();
  expect(takeUncheckedWarning()).toBe(true);
  expect(takeUncheckedWarning()).toBe(false);
  expect(takeUncheckedWarning()).toBe(false);
});
