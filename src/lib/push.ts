import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { colors } from '@/theme/colors';
import { supabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export type PushStatus = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export async function pushStatus(): Promise<PushStatus> {
  if (!Device.isDevice) return 'unsupported';
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

/** Asks for permission (call from a contextual primer, never at launch) and registers the Expo push token with the server. */
export async function enablePush(): Promise<PushStatus> {
  if (!Device.isDevice) return 'unsupported';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'CircleSync', importance: 3, lightColor: colors.primary });
  }
  let p = await Notifications.getPermissionsAsync();
  if (!p.granted && p.canAskAgain) p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return p.canAskAgain ? 'undetermined' : 'denied';
  await registerToken();
  return 'granted';
}

/** Idempotent; safe to call on every launch once permission is granted. Needs an EAS projectId (Founder TODO) to get a token. */
export async function registerToken(): Promise<void> {
  try {
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await supabase.rpc('register_device_token', { p_token: token, p_platform: Platform.OS });
  } catch {
    /* no token available (simulator, offline) — in-app inbox still works */
  }
}

/** Where a tapped notification should take the user. Pure so it can be tested. */
export function routeForNotification(data: Record<string, unknown> | undefined): string {
  const type = String(data?.type ?? '');
  if (type === 'prompt' || type === 'answered') return '/(main)/today';
  if (type === 'appreciation') return '/(main)/thread';
  if (type === 'circle_invite' || type === 'circle_ready' || type === 'circle_dissolved' || type === 'day25' || type === 'video_unlocked') return '/(main)';
  if (type === 'season' || type.startsWith('meetup')) return '/(main)/season';
  if (type === 'graduation' || type === 'ritual') return '/memory';
  if (type === 'nudge') return '/(main)/today';
  return '/notifications';
}
