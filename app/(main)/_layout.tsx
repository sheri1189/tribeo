import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useAuth } from '@/features/auth/useAuth';
import { IncomingCallWatcher } from '@/features/calls/IncomingCallWatcher';
import { setupNativeCalls } from '@/features/calls/nativeCall';
import {
  configureNotifications,
  registerPushDevice,
  routeFromNotificationResponse,
} from '@/features/notifications/push';
import { refresh } from '@/lib/rpc';
import { colors } from '@/theme/colors';

export default function MainLayout() {
  const router = useRouter();
  const signedIn = useAuth((s) => Boolean(s.session?.user.id));

  useEffect(() => {
    if (!signedIn) return;
    configureNotifications();
    void registerPushDevice();
    void setupNativeCalls(router);
    if (Platform.OS === 'web') return;

    void Notifications.getLastNotificationResponseAsync()
      .then((res) => routeFromNotificationResponse(res, router))
      .catch(() => undefined);

    const recvSub = Notifications.addNotificationReceivedListener(() => {
      void refresh('notifications_list', 'notification_unread_count', 'incoming_calls');
    });
    const respSub = Notifications.addNotificationResponseReceivedListener((res) => {
      routeFromNotificationResponse(res, router);
    });
    return () => {
      recvSub.remove();
      respSub.remove();
    };
  }, [router, signedIn]);

  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
      <IncomingCallWatcher />
    </>
  );
}
