import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import type { useRouter } from 'expo-router';
import { call, refresh } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { notificationRoute } from './model';
import { t, useLanguage } from '@/i18n';

let registeredToken: string | null = null;
let handlerConfigured = false;
let handledInitialId: string | null = null;

export function configureNotifications(): void {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;

  Notifications.setNotificationHandler({
    handleNotification: async (notification) => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: notification.request.content.sound != null,
      shouldSetBadge: true,
    }),
  });

  if (Platform.OS === 'android') {
    void Notifications.setNotificationChannelAsync('default', {
      name: t('notifications.channelGeneral'),
      importance: AndroidImportance.DEFAULT,
    }).catch(() => undefined);
    for (const sound of ['chime', 'pop', 'bell', 'gentle']) {
      void Notifications.setNotificationChannelAsync(`default-${sound}`, {
        name: t('notifications.channelGeneral'),
        importance: AndroidImportance.DEFAULT,
        sound: `${sound}.wav`,
      }).catch(() => undefined);
    }
    void Notifications.setNotificationChannelAsync('calls', {
      name: t('notifications.channelCalls'),
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 400, 250, 400],
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      bypassDnd: true,
    }).catch(() => undefined);
  }
}

export async function syncNotificationLocale(): Promise<void> {
  await call('set_notification_locale', { p_locale: useLanguage.getState().language }).catch(
    () => undefined,
  );
}

export async function registerPushDevice(): Promise<string | null> {
  void syncNotificationLocale();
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

    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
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

export function routeFromNotificationResponse(
  response: Notifications.NotificationResponse | null,
  router: ReturnType<typeof useRouter>,
): void {
  if (!response) return;
  const id = response.notification.request.identifier;
  if (handledInitialId === id) return;
  handledInitialId = id;

  const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
  const type = typeof data.type === 'string' ? data.type : '';
  const notifId = typeof data.notification_id === 'string' ? data.notification_id : '';
  if (notifId) {
    void call('mark_notification_read', { p_id: notifId }).then(() =>
      refresh('notifications_list', 'notification_unread_count'),
    );
  }
  const dest = notificationRoute(type, data);
  if (dest) {
    router.push(dest as never);
  } else {
    router.push('/(main)/notifications' as never);
  }
}

let lastDeliveryTrigger = 0;

export function triggerNotificationDelivery(): void {
  const now = Date.now();
  if (now - lastDeliveryTrigger < 5_000) return;
  lastDeliveryTrigger = now;
  void supabase.functions.invoke('deliver-notifications', { body: {} }).catch(() => undefined);
}

export function syncAppBadge(count: number): void {
  if (Platform.OS === 'web') return;
  void Notifications.setBadgeCountAsync(Math.max(0, count)).catch(() => undefined);
}
