import { supabase } from '@/lib/supabase';

export { registerPushDevice } from '@/features/notifications/push';

export function triggerBroadcastWorker(tableTalkId: string): void {
  void supabase.functions.invoke('table-talk-broadcast', { body: { table_talk_id: tableTalkId } }).catch(() => undefined);
}
