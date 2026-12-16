import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/features/auth/useAuth';

export const REPORT_REASONS = ['harassment', 'inappropriate', 'spam_scam', 'fake_profile', 'safety', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type BlockedUser = { user_id: string; first_name: string; avatar_key: string | null };
export type MyReport = { id: string; reason: string; status: 'open' | 'reviewing' | 'actioned' | 'dismissed'; created_at: string };
export type TrustedContact = { id: string; name: string; phone: string };

const check = <T>({ data, error }: { data: T; error: { message: string } | null }) => {
  if (error) throw new Error(error.message);
  return data;
};

/** Blocking and leaving change what every screen may show, so drop all cached circle data. */
function useRefreshAll() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries();
}

export function useReport() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: async (i: { userId: string; type: 'user' | 'message' | 'response'; id: string; reason: ReportReason; details: string; block: boolean }) => {
      check(await supabase.rpc('report_content', { p_target_user: i.userId, p_target_type: i.type, p_target_id: i.id, p_reason: i.reason, p_details: i.details || undefined }));
      if (i.block) check(await supabase.rpc('block_user', { p_user: i.userId }));
    },
    onSuccess: refresh,
  });
}

export function useSafetyActions() {
  const refresh = useRefreshAll();
  const block = useMutation({ mutationFn: async (userId: string) => check(await supabase.rpc('block_user', { p_user: userId })), onSuccess: refresh });
  const unblock = useMutation({ mutationFn: async (userId: string) => check(await supabase.rpc('unblock_user', { p_user: userId })), onSuccess: refresh });
  const leave = useMutation({ mutationFn: async (circleId: string) => check(await supabase.rpc('leave_circle', { p_circle: circleId })), onSuccess: refresh });
  const pause = useMutation({ mutationFn: async (i: { circleId: string; days: number }) => check(await supabase.rpc('pause_membership', { p_circle: i.circleId, p_days: i.days })), onSuccess: refresh });
  const resume = useMutation({ mutationFn: async (circleId: string) => check(await supabase.rpc('resume_membership', { p_circle: circleId })), onSuccess: refresh });
  return { block, unblock, leave, pause, resume };
}

export const useMyBlocks = () =>
  useQuery({ queryKey: ['my-blocks'], queryFn: async () => (check(await supabase.rpc('get_my_blocks')) ?? []) as unknown as BlockedUser[] });
export const useMyReports = () =>
  useQuery({ queryKey: ['my-reports'], queryFn: async () => (check(await supabase.rpc('get_my_reports')) ?? []) as unknown as MyReport[] });

export function useTrustedContacts() {
  const qc = useQueryClient();
  const uid = useAuth((s) => s.session?.user.id);
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['trusted-contacts'] });
  const list = useQuery({
    queryKey: ['trusted-contacts', uid],
    enabled: !!uid,
    queryFn: async () => (check(await supabase.from('trusted_contacts').select('id,name,phone').eq('user_id', uid!)) ?? []) as TrustedContact[],
  });
  const add = useMutation({ mutationFn: async (c: { name: string; phone: string }) => check(await supabase.from('trusted_contacts').insert({ ...c, user_id: uid! })), onSuccess: invalidate });
  const remove = useMutation({ mutationFn: async (id: string) => check(await supabase.from('trusted_contacts').delete().eq('id', id)), onSuccess: invalidate });
  return { list, add, remove };
}
