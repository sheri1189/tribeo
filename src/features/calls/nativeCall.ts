import { PermissionsAndroid, Platform } from 'react-native';
import type { useRouter } from 'expo-router';
import { APP_NAME } from '@/lib/constants';
import { call } from '@/lib/rpc';
import { t } from '@/i18n';
import type { CallSession } from './model';
import { cancelFullScreenCallNotification, registerFcmCallWake } from './fcmCallWake';

type CallKeepModule = typeof import('react-native-callkeep');
type VoipModule = typeof import('react-native-voip-push-notification');

let callKeep: CallKeepModule['default'] | null | undefined;
let setupDone = false;
let voipToken: string | null = null;
const displayed = new Set<string>();
const muteListeners = new Set<(callId: string, muted: boolean) => void>();

async function loadCallKeep(): Promise<CallKeepModule['default'] | null> {
  if (Platform.OS === 'web') return null;
  if (callKeep !== undefined) return callKeep;
  try {
    const mod = await import('react-native-callkeep');
    callKeep = mod.default ?? null;
  } catch {
    callKeep = null;
  }
  return callKeep;
}

export async function setupNativeCalls(router: ReturnType<typeof useRouter>): Promise<void> {
  if (setupDone || Platform.OS === 'web') return;
  const keep = await loadCallKeep();
  if (!keep) return;
  setupDone = true;
  try {
    await keep.setup({
      ios: {
        appName: APP_NAME,
        supportsVideo: true,
        maximumCallGroups: '1',
        maximumCallsPerCallGroup: '8',
        includesCallsInRecents: true,
      },
      android: {
        alertTitle: t('calls.nativePermissionTitle'),
        alertDescription: t('calls.nativePermissionBody'),
        cancelButton: t('common.cancel'),
        okButton: t('common.ok'),
        additionalPermissions: [PermissionsAndroid.PERMISSIONS.READ_PHONE_NUMBERS],
        selfManaged: false,
        foregroundService: {
          channelId: 'calls',
          channelName: t('notifications.channelCalls'),
          notificationTitle: t('calls.inProgress'),
        },
      },
    });
    if (Platform.OS === 'android') keep.registerAndroidEvents();
    keep.setAvailable(true);
  } catch {
    return;
  }

  keep.addEventListener('answerCall', ({ callUUID }) => {
    router.push({
      pathname: '/(main)/call',
      params: { call: callUUID, incoming: '1', nativeAnswer: '1' },
    } as never);
  });
  keep.addEventListener('endCall', ({ callUUID }) => {
    if (!displayed.has(callUUID)) return;
    displayed.delete(callUUID);
    void call('reject_call', { p_call_id: callUUID }).then(async (r) => {
      if (!r.ok) await call('end_call', { p_call_id: callUUID, p_reason: 'ended' });
    });
  });
  keep.addEventListener('didPerformSetMutedCallAction', ({ callUUID, muted }) => {
    muteListeners.forEach((listener) => listener(callUUID, muted));
  });
  keep.addEventListener('didDisplayIncomingCall', ({ callUUID, error }) => {
    if (!error) displayed.add(callUUID);
  });

  if (Platform.OS === 'ios') await setupVoipPush(router);
  if (Platform.OS === 'android') void registerFcmCallWake();
}

async function setupVoipPush(router: ReturnType<typeof useRouter>): Promise<void> {
  let voip: VoipModule['default'];
  try {
    voip = (await import('react-native-voip-push-notification')).default;
  } catch {
    return;
  }
  voip.addEventListener('register', (token) => {
    voipToken = token;
    void call('register_voip_token', { p_token: token });
  });
  voip.addEventListener('invalidate', ({ token }) => {
    const stale = token || voipToken;
    voipToken = null;
    if (stale) void call('unregister_voip_token', { p_token: stale });
  });
  voip.addEventListener('notification', (payload) => {
    const data = payload as { uuid?: string; call_id?: string; kind?: string };
    const callId = data.uuid || data.call_id;
    if (callId) displayed.add(callId);
    if (callId) {
      router.push({
        pathname: '/(main)/call',
        params: { call: callId, incoming: '1', kind: data.kind === 'video' ? 'video' : 'voice' },
      } as never);
      voip.onVoipNotificationCompleted(callId);
    }
  });
  voip.registerVoipToken();
}

export async function displayNativeIncomingCall(
  session: CallSession,
  callerName: string,
): Promise<boolean> {
  const keep = await loadCallKeep();
  if (!keep || displayed.has(session.id)) return false;
  try {
    keep.displayIncomingCall(
      session.id,
      callerName,
      callerName,
      'generic',
      session.kind === 'video',
    );
    displayed.add(session.id);
    return true;
  } catch {
    return false;
  }
}

export async function reportNativeOutgoingCall(
  session: CallSession,
  calleeName: string,
): Promise<void> {
  const keep = await loadCallKeep();
  if (!keep) return;
  try {
    keep.startCall(session.id, calleeName, calleeName, 'generic', session.kind === 'video');
    displayed.add(session.id);
  } catch {
    return;
  }
}

export async function reportNativeCallConnected(callId: string): Promise<void> {
  const keep = await loadCallKeep();
  if (!keep) return;
  try {
    keep.reportConnectedOutgoingCallWithUUID(callId);
    keep.setCurrentCallActive(callId);
  } catch {
    return;
  }
}

export async function endNativeCall(
  callId: string,
  reason: 'ended' | 'missed' | 'rejected' | 'cancelled',
): Promise<void> {
  const keep = await loadCallKeep();
  displayed.delete(callId);
  void cancelFullScreenCallNotification(callId);
  if (!keep) return;
  try {
    const reasons = { ended: 2, missed: 6, rejected: 5, cancelled: 2 } as const;
    keep.reportEndCallWithUUID(callId, reasons[reason]);
  } catch {
    return;
  }
}

export async function setNativeCallMuted(callId: string, muted: boolean): Promise<void> {
  const keep = await loadCallKeep();
  if (!keep) return;
  try {
    keep.setMutedCall(callId, muted);
  } catch {
    return;
  }
}

export function onNativeCallMuted(listener: (callId: string, muted: boolean) => void): () => void {
  muteListeners.add(listener);
  return () => muteListeners.delete(listener);
}

export async function unregisterVoipToken(): Promise<void> {
  if (!voipToken) return;
  const token = voipToken;
  voipToken = null;
  await call('unregister_voip_token', { p_token: token });
}
