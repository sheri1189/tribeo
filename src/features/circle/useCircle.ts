import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export type HomeMember = {
  user_id: string; first_name: string; avatar_key: string | null; interests: string[]; shared_interests: string[]; why_fit: string | null;
  status: string; is_me: boolean; photo_path: string | null; has_photo: boolean; answered_today: boolean;
};
export type CircleHome = {
  now: string;
  circle: { id: string; name: string; type: string; status: string; started_at: string | null; video_unlocks_at: string | null; invite_deadline: string | null; backfill_until: string | null; day: number };
  my_status: string;
  active_count: number;
  members: HomeMember[];
  current_prompt_id: string | null;
};

export const useCircleHome = (id: string | undefined) =>
  useQuery({
    queryKey: ['circle-home', id],
    enabled: !!id,
    refetchInterval: 15_000,
    queryFn: async () => {
      // Lazy tick so prompts/invites/milestones advance even without cron (and at Time Machine speed).
      await supabase.rpc('tick_circle', { p_circle: id! });
      await supabase.rpc('tick_season', { p_circle: id! });
      const { data, error } = await supabase.rpc('get_circle_home', { p_circle: id! });
      if (error) throw error;
      return data as unknown as CircleHome;
    },
  });

export function useRespondToInvite(circleId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (accept: boolean) => {
      const { data, error } = await supabase.rpc('respond_to_circle_invite', { p_circle: circleId, p_accept: accept });
      if (error) throw error;
      return data;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['circle-home'] });
      void qc.invalidateQueries({ queryKey: ['my-circles'] });
      void qc.invalidateQueries({ queryKey: ['pool-status'] });
    },
  });
}
