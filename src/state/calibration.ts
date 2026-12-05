import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Language, SpeakerProfile } from '../types';

const key = (lang: Language) => `profile.${lang}`;

export async function loadProfile(lang: Language): Promise<SpeakerProfile | null> {
  const raw = await AsyncStorage.getItem(key(lang));
  if (!raw) return null;
  try { return JSON.parse(raw) as SpeakerProfile; } catch { return null; }
}

export async function saveProfile(lang: Language, p: SpeakerProfile): Promise<void> {
  await AsyncStorage.setItem(key(lang), JSON.stringify(p));
}
