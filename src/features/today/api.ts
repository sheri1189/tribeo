import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { signedUrl, uploadFile } from '@/lib/storage';
import { useAuth } from '@/features/auth/useAuth';

export type TodayPrompt = {
  id: string; day_number: number; text: string; theme: string | null; allowed_kinds: ('text' | 'voice' | 'photo' | 'video')[];
  host_id: string | null; host_name: string | null; is_host: boolean; drops_at: string; expires_at: string; status: 'open' | 'late' | 'closed';
};
export type TodayData = {
  day: number;
  prompt: TodayPrompt | null;
  answered: { user_id: string; is_late: boolean; response_id: string | null }[];
  my_response_id: string | null;
};

export const useToday = (circleId: string | undefined, day?: number) =>
  useQuery({
    queryKey: ['today', circleId, day ?? 'latest'],
    enabled: !!circleId,
    refetchInterval: 12_000,
    queryFn: async () => {
      await supabase.rpc('tick_circle', { p_circle: circleId! });
      const { data, error } = await supabase.rpc('get_today_prompt', { p_circle: circleId!, p_day: day as number });
      if (error) throw error;
      return data as unknown as TodayData;
    },
  });

export type ResponseRow = {
  id: string; user_id: string; kind: 'text' | 'voice' | 'photo' | 'video'; body: string | null; media_path: string | null;
  duration_sec: number | null; is_late: boolean; created_at: string | null;
};

/** Only returns rows RLS lets this user read: their own, plus everyone's once they have answered. */
export const useResponses = (promptId: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: ['responses', promptId],
    enabled: !!promptId && enabled,
    refetchInterval: 12_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('responses').select('id,user_id,kind,body,media_path,duration_sec,is_late,created_at').eq('prompt_id', promptId!).order('created_at');
      if (error) throw error;
      return (data ?? []) as ResponseRow[];
    },
  });

export const useMediaUrl = (r: ResponseRow | undefined) =>
  useQuery({
    queryKey: ['media-url', r?.media_path],
    enabled: !!r?.media_path,
    staleTime: 50 * 60_000,
    queryFn: () => signedUrl(r!.kind === 'voice' ? 'voice' : 'responses', r!.media_path!, 3600),
  });

export type SubmitInput =
  | { kind: 'text'; body: string }
  | { kind: 'voice'; uri: string; durationSec: number; body?: string }
  | { kind: 'photo'; uri: string; body?: string };

export function useSubmitResponse(circleId: string, promptId: string) {
  const qc = useQueryClient();
  const uid = useAuth((s) => s.session?.user.id);
  return useMutation({
    mutationFn: async (input: SubmitInput) => {
      let path: string | undefined;
      if (input.kind === 'voice') path = await uploadFile('voice', `${circleId}/${uid}`, input.uri, 'm4a', 'audio/mp4');
      if (input.kind === 'photo') path = await uploadFile('responses', `${circleId}/${uid}`, input.uri, 'jpg', 'image/jpeg');
      const { data, error } = await supabase.rpc('submit_response', {
        p_prompt: promptId, p_kind: input.kind, p_body: ('body' in input ? input.body : undefined) as string, p_media_path: path as string,
        p_duration: (input.kind === 'voice' ? input.durationSec : undefined) as number,
      });
      if (error) throw error;
      return data as unknown as { id: string; is_late: boolean; moderation: string; crisis: boolean };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['today', circleId] });
      void qc.invalidateQueries({ queryKey: ['responses', promptId] });
      void qc.invalidateQueries({ queryKey: ['circle-home', circleId] });
      void qc.invalidateQueries({ queryKey: ['prompt-days', circleId] });
    },
  });
}

export const usePromptDays = (circleId: string | undefined) =>
  useQuery({
    queryKey: ['prompt-days', circleId],
    enabled: !!circleId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_prompt_days', { p_circle: circleId! });
      if (error) throw error;
      return (data ?? []) as unknown as { day_number: number; answered: boolean }[];
    },
  });

export type HostDuty = { day_number: number; text: string; source: string; drops_at: string } | null;
export const useHostDuty = (circleId: string | undefined) =>
  useQuery({
    queryKey: ['host-duty', circleId],
    enabled: !!circleId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_my_host_duty', { p_circle: circleId! });
      if (error) throw error;
      return ((data as { duty: HostDuty }).duty ?? null) as HostDuty;
    },
  });
