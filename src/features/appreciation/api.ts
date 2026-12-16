import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/features/auth/useAuth';

export const useSentNotes = () => {
  const uid = useAuth((s) => s.session?.user.id);
  return useQuery({
    queryKey: ['sent-notes', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('appreciation_notes').select('response_id').eq('from_user', uid!);
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.response_id as string));
    },
  });
};

export function useSendAppreciation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ responseId, note }: { responseId: string; note: string }) => {
      const { data, error } = await supabase.rpc('send_appreciation', { p_response: responseId, p_note: note });
      if (error) throw error;
      return data;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['sent-notes'] }),
  });
}

export type Note = { id: string; note: string; created_at: string; read: boolean; from_first_name: string; from_avatar_key: string | null; response_id: string };

export const useNotes = () =>
  useQuery({
    queryKey: ['notes'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_my_appreciation_notes');
      if (error) throw error;
      return (data ?? []) as unknown as Note[];
    },
  });

export const noteErrorKey = (message: string | undefined): string => {
  const m = message ?? '';
  for (const c of ['already_sent', 'daily_limit', 'contact_info_blocked', 'content_not_allowed', 'invalid_note', 'not_allowed', 'cannot_appreciate_self']) if (m.includes(c)) return `appreciation.err.${c}`;
  return 'common.genericError';
};
