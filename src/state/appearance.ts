import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Light or dark look: follow the phone (System), or always Light / always Dark. */
export type AppearanceChoice = 'system' | 'light' | 'dark';

const KEY = 'ui.appearance';
let current: AppearanceChoice = 'system';
const listeners = new Set<() => void>();

const isChoice = (v: unknown): v is AppearanceChoice => v === 'system' || v === 'light' || v === 'dark';

/** Overrides the colour scheme for the whole app (screens, keyboard, alerts); 'unspecified' = the phone's own. */
function apply(choice: AppearanceChoice) {
  current = choice;
  Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice);
  listeners.forEach((l) => l());
}

export const getAppearance = (): AppearanceChoice => current;

/** At start-up: apply the saved choice. */
export async function loadAppearance(): Promise<void> {
  const v = await AsyncStorage.getItem(KEY).catch(() => null);
  apply(isChoice(v) ? v : 'system');
}

export async function setAppearance(choice: AppearanceChoice): Promise<void> {
  apply(choice);
  await AsyncStorage.setItem(KEY, choice).catch(() => {});
}

export function useAppearance(): AppearanceChoice {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, getAppearance);
}
