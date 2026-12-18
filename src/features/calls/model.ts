import { requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { Camera } from 'expo-camera';
import type { PersonSummary } from '@/components/PersonRow';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

export type CallKind = 'voice' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'missed' | 'rejected' | 'cancelled';

export type CallParticipant = PersonSummary & {
  joined_at: string | null;
  left_at: string | null;
};

export type CallSession = {
  id: string;
  conversation_id: string;
  conversation_kind: 'direct' | 'group' | 'tribe';
  title: string | null;
  started_by: string;
  kind: CallKind;
  status: CallStatus;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
  participants: CallParticipant[];
};

export type CallHistoryItem = {
  id: string;
  conversation_id: string;
  conversation_kind: 'direct' | 'group' | 'tribe';
  title: string | null;
  kind: CallKind;
  status: CallStatus;
  direction: 'incoming' | 'outgoing';
  missed: boolean;
  duration_seconds: number;
  created_at: string;
  peer: PersonSummary | null;
  participants_count: number;
};

export type IceServer = {
  urls: string | string[];
  username?: string;
  credential?: string;
};

export type IceConfig = {
  iceServers: IceServer[];
  turnConfigured: boolean;
};

export async function fetchIceServers(): Promise<IceConfig> {
  const fallback: IceConfig = { iceServers: [{ urls: env.stunUrls }], turnConfigured: false };
  try {
    const { data, error } = await supabase.functions.invoke<IceConfig>('ice-servers', { body: {} });
    if (error || !data?.iceServers?.length) return fallback;
    return data;
  } catch {
    return fallback;
  }
}

export async function requestCallPermissions(kind: CallKind): Promise<{ ok: boolean; denied: 'mic' | 'camera' | null }> {
  const mic = await requestRecordingPermissionsAsync();
  if (!mic.granted) return { ok: false, denied: 'mic' };
  if (kind === 'video') {
    const cam = await Camera.requestCameraPermissionsAsync();
    if (!cam.granted) return { ok: false, denied: 'camera' };
  }
  return { ok: true, denied: null };
}

export async function applyCallAudioMode(speaker: boolean): Promise<void> {
  try {
    await setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
      shouldRouteThroughEarpiece: !speaker,
    });
  } catch {
    return;
  }
}

export async function resetCallAudioMode(): Promise<void> {
  try {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: 'mixWithOthers',
      shouldRouteThroughEarpiece: false,
    });
  } catch {
    return;
  }
}
