import { act, renderHook } from '@testing-library/react-native';
import { MAX_RETRIES, useAnswer } from '../../src/lessons/useAnswer';

test('a graded result is the answer; later results can’t change it', async () => {
  const { result } = await renderHook(() => useAnswer());
  await act(async () => result.current.onResult({ outcome: 'wrong', tonesOnly: false, score: 40 }));
  await act(async () => result.current.onResult({ outcome: 'correct', tonesOnly: false, score: 100 }));
  expect(result.current.answer).toEqual({ outcome: 'wrong', tonesOnly: false, score: 40 });
  expect(result.current.firstTry).toBe(true);
});

test(`${MAX_RETRIES} try-agains count as wrong, and a pass after that can’t undo it`, async () => {
  const { result } = await renderHook(() => useAnswer());
  for (let i = 0; i < MAX_RETRIES; i++) await act(async () => result.current.onResult({ outcome: 'retry', tonesOnly: false }));
  expect(result.current.answer).toEqual({ outcome: 'wrong', tonesOnly: false });
  await act(async () => result.current.onResult({ outcome: 'correct', tonesOnly: false, score: 100 }));
  expect(result.current.answer?.outcome).toBe('wrong');
  expect(result.current.firstTry).toBe(false);
});

test('reset readies it for the next exercise', async () => {
  const { result } = await renderHook(() => useAnswer());
  await act(async () => result.current.onResult({ outcome: 'retry', tonesOnly: false }));
  await act(async () => result.current.onResult({ outcome: 'correct', tonesOnly: false }));
  await act(async () => result.current.reset());
  expect(result.current.answer).toBeNull();
  await act(async () => result.current.onResult({ outcome: 'correct', tonesOnly: false }));
  expect(result.current.answer?.outcome).toBe('correct');
  expect(result.current.firstTry).toBe(true);
});
