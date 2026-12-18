import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import type { Router } from 'expo-router';
import { call, refresh } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { notificationRoute } from './model';

let registeredToken: string | null = null;
let handlerConfigured = false;
let handledInitialId: string | null = null;

export function configureNotifications(): void {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });

  if (Platform.OS === 'android') {
    void Notifications.setNotificationChannelAsync('default', {
      name: 'General',
      importance: Notifications.AndroidImportance.DEFAULT,
    }).catch(() => undefined);
    void Notifications.setNotificationChannelAsync('calls', {
      name: 'Incoming calls',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 400, 250, 400],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: true,
    }).catch(() => undefined);
  }
}

export async function registerPushDevice(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  if (registeredToken) return registeredToken;
  try {
    configureNotifications();
    const perm = await Notifications.getPermissionsAsync();
    let status = perm.status;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== 'granted') return null;

    const projectId =
      (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ??
      Constants.easConfig?.projectId;

    const tokenRes = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    if (!tokenRes.data) return null;

    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    const r = await call('register_push_device', { p_token: tokenRes.data, p_platform: platform });
    if (r.ok) {
      registeredToken = tokenRes.data;
      return tokenRes.data;
    }
    return null;
  } catch {
    return null;
  }
}

export async function unregisterPushDevice(): Promise<void> {
  const token = registeredToken;
  registeredToken = null;
  if (!token) return;
  await call('unregister_push_device', { p_token: token }).catch(() => undefined);
}

export function routeFromNotificationResponse(response: Notifications.NotificationResponse | null, router: Router): void {
  if (!response) return;
  const id = response.notification.request.identifier;
  if (handledInitialId === id) return;
  handledInitialId = id;

  const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
  const type = typeof data.type === 'string' ? data.type : '';
  const notifId = typeof data.notification_id === 'string' ? data.notification_id : '';
  if (notifId) {
    void call('mark_notification_read', { p_id: notifId }).then(() => refresh('notifications_list', 'notification_unread_count'));
  }
  const dest = notificationRoute(type, data);
  if (dest) {
    router.push(dest as never);
  } else {
    router.push('/(main)/notifications' as never);
  }
}

export function triggerNotificationDelivery(): void {
  void supabase.functions.invoke('deliver-notifications', { body: {} }).catch(() => undefined);
}
