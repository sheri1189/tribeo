import { Appearance, DevSettings, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';

export type ThemeChoice = 'dark' | 'light' | 'system';
const KEY = 'tb.theme';

/** Read synchronously: styles are created while modules load, before any async storage could answer. */
export function themeChoice(): ThemeChoice {
  try {
    const v = SecureStore.getItem(KEY);
    return v === 'light' || v === 'system' ? v : 'dark';
  } catch {
    return 'dark';
  }
}

export function themeMode(): 'dark' | 'light' {
  const choice = themeChoice();
  if (choice !== 'system') return choice;
  return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
}

/** Saves the choice and restarts the JavaScript app so every style picks up the new palette. */
export async function setThemeChoice(choice: ThemeChoice): Promise<void> {
  SecureStore.setItem(KEY, choice);
  await reloadApp();
}

/** Restarts the JavaScript app (theme and language changes apply at start). */
export async function reloadApp(): Promise<void> {
  if (Platform.OS === 'web') globalThis.location?.reload();
  else if (__DEV__) DevSettings.reload();
  else await Updates.reloadAsync();
}
