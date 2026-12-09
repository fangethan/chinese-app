import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CourseUnit } from '../content/course';
import { createSession, type Session } from './session';

/** A lesson in progress, saved on the phone so it can be resumed (design §7m). */
const key = (unitId: string) => `session.${unitId}`;

export async function saveSession(s: Session): Promise<void> {
  const { rand: _rand, ...data } = s;
  await AsyncStorage.setItem(key(s.unitId), JSON.stringify(data));
}

/** The saved lesson, or null if there is none or the lesson's content has changed since. */
export async function loadSession(unit: CourseUnit): Promise<Session | null> {
  const raw = await AsyncStorage.getItem(key(unit.id));
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Omit<Session, 'rand'>;
    const fresh = createSession(unit);
    // Same words, phrases and lines in the same places; anything else means the lesson changed.
    const shape = (xs: { id: string; isPhrase: boolean; isLine: boolean }[]) =>
      xs.map((t) => `${t.id}:${t.isPhrase}:${t.isLine}`).join('|');
    if (data.unitId === unit.id && Array.isArray(data.tracks) && shape(data.tracks) === shape(fresh.tracks)) {
      return { ...data, rand: Math.random };
    }
  } catch {
    // unreadable: dropped below
  }
  await clearSession(unit.id);
  return null;
}

export async function clearSession(unitId: string): Promise<void> {
  await AsyncStorage.removeItem(key(unitId));
}

/** Ids of units with a lesson in progress. */
export async function savedSessionIds(): Promise<string[]> {
  const keys = await AsyncStorage.getAllKeys();
  return keys.filter((k) => k.startsWith('session.')).map((k) => k.slice('session.'.length));
}
