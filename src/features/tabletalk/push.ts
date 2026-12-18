import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { call } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';

let registered = false;

export async function registerPushDevice(): Promise<void> {
  if (registered || Platform.OS === 'web') return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    let status = perm.status;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== 'granted') return;

    const projectId =
      (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ??
      Constants.easConfig?.projectId;

    const tokenRes = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    if (!tokenRes.data) return;

    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    const r = await call('register_push_device', { p_token: tokenRes.data, p_platform: platform });
    if (r.ok) registered = true;
  } catch {
    return;
  }
}

export function triggerBroadcastWorker(tableTalkId: string): void {
  void supabase.functions.invoke('table-talk-broadcast', { body: { table_talk_id: tableTalkId } }).catch(() => undefined);
}

