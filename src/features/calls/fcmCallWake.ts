import { Platform } from 'react-native';
import { call } from '@/lib/rpc';
import { t } from '@/i18n';

type MessagingModule = typeof import('@react-native-firebase/messaging');
type NotifeeModule = typeof import('@notifee/react-native');

let registered = false;

export async function displayFullScreenCallNotification(data: Record<string, string>): Promise<void> {
  if (Platform.OS !== 'android' || data.type !== 'call_incoming' || !data.uuid) return;
  const notifeeModule: NotifeeModule = await import('@notifee/react-native');
  const notifee = notifeeModule.default;
  await notifee.createChannel({
    id: 'calls',
    name: t('notifications.channelCalls'),
    importance: notifeeModule.AndroidImportance.HIGH,
    vibration: true,
    vibrationPattern: [400, 250, 400],
  });
  await notifee.displayNotification({
    id: data.uuid,
    title: data.title || t('calls.incomingVoice'),
    body: data.callerName || 'Tribeo',
    data,
    android: {
      channelId: 'calls',
      category: notifeeModule.AndroidCategory.CALL,
      importance: notifeeModule.AndroidImportance.HIGH,
      ongoing: true,
      autoCancel: false,
      timeoutAfter: 45_000,
      fullScreenAction: { id: 'incoming-call', launchActivity: 'default' },
      pressAction: { id: 'incoming-call', launchActivity: 'default' },
      actions: [
        { title: t('calls.accept'), pressAction: { id: 'answer', launchActivity: 'default' } },
        { title: t('calls.reject'), pressAction: { id: 'decline' } },
      ],
    },
  });
}

export async function cancelFullScreenCallNotification(callId: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const notifee = (await import('@notifee/react-native')).default;
    await notifee.cancelNotification(callId);
  } catch {
    return;
  }
}

export async function registerFcmCallWake(): Promise<void> {
  if (registered || Platform.OS !== 'android') return;
  registered = true;
  try {
    const messagingModule: MessagingModule = await import('@react-native-firebase/messaging');
    const messaging = messagingModule.getMessaging();
    const token = await messagingModule.getToken(messaging);
    if (token) await call('register_fcm_token', { p_token: token });
    messagingModule.onTokenRefresh(messaging, (next) => {
      void call('register_fcm_token', { p_token: next });
    });
  } catch {
    registered = false;
  }
}
