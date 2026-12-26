import { useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Light or dark look: follow the phone (System), or always Light / always Dark. */
export type AppearanceChoice = 'system' | 'light' | 'dark';

const KEY = 'ui.appearance';
let current: AppearanceChoice = 'system';
/** Bumped by every choice the learner makes, so a slower start-up load never undoes it. */
let choiceVersion = 0;
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

const isChoice = (v: unknown): v is AppearanceChoice => v === 'system' || v === 'light' || v === 'dark';

/** Overrides the colour scheme for the whole app (screens, keyboard, alerts); 'unspecified' = the phone's own. */
function apply(choice: AppearanceChoice) {
  current = choice;
  // A web page can't override it: there useTheme reads the choice itself.
  if (Platform.OS !== 'web') Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice);
  listeners.forEach((l) => l());
}

export const getAppearance = (): AppearanceChoice => current;

/** At start-up: apply the saved choice (unless the learner already picked one meanwhile). */
export async function loadAppearance(): Promise<void> {
  const version = choiceVersion;
  const v = await AsyncStorage.getItem(KEY).catch(() => null);
  if (version === choiceVersion) apply(isChoice(v) ? v : 'system');
}

/** Load once per launch; resolves when the saved look is applied (the app waits for it before drawing). */
export function appearanceLoaded(): Promise<void> {
  loaded ??= loadAppearance().catch(() => {});
  return loaded;
}

export async function setAppearance(choice: AppearanceChoice): Promise<void> {
  choiceVersion++;
  apply(choice);
  await AsyncStorage.setItem(KEY, choice).catch(() => {});
}

export function useAppearance(): AppearanceChoice {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, getAppearance);
}
