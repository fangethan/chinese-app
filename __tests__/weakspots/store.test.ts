import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadWeakSpots, recordAttempt, topWeakSpots } from '../../src/weakspots/store';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
beforeEach(() => AsyncStorage.clear());

const tone32 = { kind: 'tone' as const, expected: '3', heard: '2' };

test('each mistake adds 1; a correct attempt on the same target takes off 0.5; never below 0', async () => {
  await recordAttempt('mandarin', { mistakes: [tone32], correctTargets: [] });
  await recordAttempt('mandarin', { mistakes: [tone32], correctTargets: [] });
  expect((await loadWeakSpots('mandarin'))['tone:3>2']).toBe(2);
  await recordAttempt('mandarin', { mistakes: [], correctTargets: ['tone:3'] });
  expect((await loadWeakSpots('mandarin'))['tone:3>2']).toBe(1.5);
  for (let i = 0; i < 5; i++) await recordAttempt('mandarin', { mistakes: [], correctTargets: ['tone:3'] });
  expect((await loadWeakSpots('mandarin'))['tone:3>2'] ?? 0).toBe(0);
  expect(await loadWeakSpots('cantonese')).toEqual({});
});

test('the same confusion twice in one attempt counts once', async () => {
  await recordAttempt('mandarin', { mistakes: [tone32, tone32], correctTargets: [] });
  expect((await loadWeakSpots('mandarin'))['tone:3>2']).toBe(1);
});

test('top weak spots: count 2 or more, highest first', () => {
  expect(topWeakSpots({ 'tone:3>2': 3, 'initial:zh>z': 2, 'tone:1>4': 1.5 }, 2)).toEqual(['tone:3>2', 'initial:zh>z']);
  expect(topWeakSpots({ 'tone:1>4': 1.5 }, 2)).toEqual([]);
});
