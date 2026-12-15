import { Linking, Platform } from 'react-native';

/** Deep link to OS settings for permission-denied states (the only sanctioned "system" fallback). */
export async function openAppSettings(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Linking.openSettings();
}
