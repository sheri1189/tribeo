import { Platform } from 'react-native';
import { displayFullScreenCallNotification } from './fcmCallWake';

if (Platform.OS === 'android') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const messagingModule = require('@react-native-firebase/messaging') as typeof import('@react-native-firebase/messaging');
    const messaging = messagingModule.getMessaging();
    messagingModule.setBackgroundMessageHandler(messaging, async (message) => {
      const data = (message.data ?? {}) as Record<string, string>;
      await displayFullScreenCallNotification(data);
    });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const notifeeModule = require('@notifee/react-native') as typeof import('@notifee/react-native');
    notifeeModule.default.onBackgroundEvent(async ({ type, detail }) => {
      if (type === notifeeModule.EventType.ACTION_PRESS && detail.pressAction?.id === 'decline') {
        const id = detail.notification?.id;
        if (id) await notifeeModule.default.cancelNotification(id);
      }
    });
  } catch {
    void 0;
  }
}
