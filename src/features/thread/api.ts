import { toast } from '@/components/ui/Toast';
import { t } from '@/i18n';
import { useCallback, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { uploadFile } from '@/lib/storage';
import { useAuth } from '@/features/auth/useAuth';

export type Message = {
  id: string; circle_id: string; user_id: string | null; kind: 'text' | 'voice' | 'system'; body: string | null; media_path: string | null;
  reply_to: string | null; moderation: string | null; deleted_at: string | null; created_at: string | null;
  /** client-only */
  pending?: boolean; failed?: boolean;
};

const key = (circleId: string) => ['messages', circleId];

/** Latest 100 messages (oldest → newest) with realtime inserts/updates merged in. RLS hides blocked users' messages. */
export function useMessages(circleId: string | undefined) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: key(circleId ?? ''),
    enabled: !!circleId,
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('circle_messages').select('*').eq('circle_id', circleId!).order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return ((data ?? []) as Message[]).reverse();
    },
  });

  useEffect(() => {
    if (!circleId) return;
    const ch = supabase
      .channel(`thread:${circleId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'circle_messages', filter: `circle_id=eq.${circleId}` }, (payload) => {
        const row = payload.new as Message;
        if (!row?.id) return;
        qc.setQueryData<Message[]>(key(circleId), (old) => {
          const list = old ?? [];
          const i = list.findIndex((m) => m.id === row.id);
          if (i >= 0) return list.map((m, j) => (j === i ? row : m));
          // drop the optimistic copy of our own message, if any
          return [...list.filter((m) => !(m.pending && m.user_id === row.user_id && m.body === row.body)), row];
        });
      })
      // The database listener becomes ready a moment after the channel joins: refetch to pick up anything sent in between.
      .on('system', {}, (s: { status?: string }) => {
        if (s.status === 'ok') void qc.invalidateQueries({ queryKey: key(circleId) });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [circleId, qc]);
  return q;
}

export type SendInput = { kind: 'text'; body: string; replyTo?: string | null } | { kind: 'voice'; uri: string; durationSec: number; replyTo?: string | null };

export function useSendMessage(circleId: string) {
  const qc = useQueryClient();
  const uid = useAuth((s) => s.session?.user.id) ?? null;
  const mutation = useMutation({
    mutationFn: async (input: SendInput & { tempId: string }) => {
      let path: string | undefined;
      if (input.kind === 'voice') path = await uploadFile('voice', `${circleId}/${uid}`, input.uri, 'm4a', 'audio/mp4');
      const { data, error } = await supabase.rpc('post_message', {
        p_circle: circleId, p_body: (input.kind === 'text' ? input.body : undefined) as string, p_kind: input.kind, p_media_path: path as string, p_reply_to: (input.replyTo ?? undefined) as string,
      });
      if (error) throw error;
      if ((data as { crisis?: boolean }).crisis) toast.info(t('today.crisis'));
      return data as unknown as Message;
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: key(circleId) });
      const optimistic: Message = {
        id: input.tempId, circle_id: circleId, user_id: uid, kind: input.kind, body: input.kind === 'text' ? input.body : null, media_path: input.kind === 'voice' ? input.uri : null,
        reply_to: input.replyTo ?? null, moderation: 'approved', deleted_at: null, created_at: new Date().toISOString(), pending: true,
      };
      qc.setQueryData<Message[]>(key(circleId), (old) => [...(old ?? []), optimistic]);
    },
    onError: (_e, input) => {
      qc.setQueryData<Message[]>(key(circleId), (old) => (old ?? []).map((m) => (m.id === input.tempId ? { ...m, pending: false, failed: true } : m)));
    },
    onSuccess: (row, input) => {
      qc.setQueryData<Message[]>(key(circleId), (old) => {
        const list = (old ?? []).filter((m) => m.id !== input.tempId);
        return list.some((m) => m.id === row.id) ? list : [...list, row];
      });
    },
  });
  const send = useCallback((input: SendInput) => mutation.mutate({ ...input, tempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }), [mutation]);
  const dismiss = useCallback((id: string) => qc.setQueryData<Message[]>(key(circleId), (old) => (old ?? []).filter((m) => m.id !== id)), [qc, circleId]);
  return { send, dismiss, isSending: mutation.isPending };
}

export function useDeleteMessage(circleId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('delete_message', { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: key(circleId) }),
  });
}
