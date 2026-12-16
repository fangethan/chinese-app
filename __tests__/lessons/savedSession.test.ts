import AsyncStorage from '@react-native-async-storage/async-storage';
import { createSession, nextExercise, recordOutcome, sessionProgress } from '../../src/lessons/session';
import { clearSession, loadSession, saveSession } from '../../src/lessons/savedSession';
import type { CourseUnit } from '../../src/content/course';
import type { PracticeItem } from '../../src/content/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const item = (id: string): PracticeItem => ({ id, lang: 'mandarin', text: id, english: id, syllables: [], spoken: [] });
const unit = (ids: string[], lines: string[] = []): CourseUnit => ({
  id: 'u', lang: 'mandarin', stage: 1, index: 0, title: 't', goal: 'g', phrases: [],
  items: ids.map(item),
  dialogue: lines.flatMap((l) => [{ speaker: 'them' as const, item: item(`${l}-q`) }, { speaker: 'you' as const, item: item(l) }]),
});

beforeEach(() => AsyncStorage.clear());

test('a lesson in progress is saved and comes back exactly where it was', async () => {
  const u = unit(['a', 'b']);
  let s = createSession(u);
  for (let i = 0; i < 3; i++) s = recordOutcome(s, nextExercise(s)!, 'correct');
  await saveSession(s);
  const back = await loadSession(u);
  expect(back).not.toBeNull();
  expect({ ...back!, rand: null }).toEqual({ ...s, rand: null });
  expect(typeof back!.rand).toBe('function');
});

test('a save from before the lesson changed is thrown away', async () => {
  await saveSession(createSession(unit(['a', 'b'])));
  expect(await loadSession(unit(['a', 'c']))).toBeNull();
});

test('a save whose words became phrases (same ids, different parts) is thrown away and removed', async () => {
  await saveSession(createSession(unit(['a', 'b'])));
  const changed = { ...unit(['a']), phrases: [item('b')] };
  expect(await loadSession(changed)).toBeNull();
  expect(await AsyncStorage.getItem('session.u')).toBeNull();
});

test('clearing forgets the save', async () => {
  const u = unit(['a']);
  await saveSession(createSession(u));
  await clearSession('u');
  expect(await loadSession(u)).toBeNull();
});

test('a broken save is ignored', async () => {
  await AsyncStorage.setItem('session.u', '{not json');
  expect(await loadSession(unit(['a']))).toBeNull();
});

test('practising just the conversation asks only the "you" lines, and the bar counts them', () => {
  let s = createSession(unit(['a', 'b'], ['l1', 'l2']), Math.random, { part: 'conversation' });
  expect(sessionProgress(s)).toMatchObject({ finished: 0, total: 2 });
  const asked: string[] = [];
  for (let ex = nextExercise(s); ex; ex = nextExercise(s)) { asked.push(`${ex.kind}:${ex.itemId}`); s = recordOutcome(s, ex, 'correct'); }
  expect(asked).toEqual(['use:l1', 'use:l2']);
  expect(sessionProgress(s)).toEqual({ finished: 2, total: 2, right: 2, needed: 2 });
});

test('the bar counts every right answer, not only finished words (each word needs 3)', () => {
  let s = createSession(unit(['a', 'b']), () => 0);
  const ex = nextExercise(s)!;
  s = recordOutcome(s, ex, 'correct');
  expect(sessionProgress(s)).toMatchObject({ finished: 0, total: 2, right: 1, needed: 6 });
});
