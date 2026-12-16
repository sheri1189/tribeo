import { supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';

export type CallMode = 'audio' | 'video';
export type CallAccess = { audio: boolean; video: boolean; unlocks_at: string | null; day: number; room: string };
export type CallSession =
  | { kind: 'mock' }
  | { kind: 'livekit'; url: string; token: string };

/**
 * Joins a call. The Day-25 / Day-30 gate is always checked server-side. Until the LiveKit function is deployed and the
 * native SDK is added (dev build), this returns a mock session so the room can be exercised end to end.
 */
export async function joinCall(circleId: string, mode: CallMode): Promise<CallSession> {
  const { data, error } = await supabase.rpc('video_access', { p_circle: circleId });
  if (error) throw new Error(error.message);
  if (!(data as unknown as CallAccess)[mode]) throw new Error('locked');
  track('video_joined', { mode });
  return { kind: 'mock' };
}
