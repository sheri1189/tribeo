import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export type PoolStatus = { in_pool: boolean; city_id?: string; city_name?: string; pool_count?: number; pool_target?: number; city_open?: boolean; position?: number };

export const usePoolStatus = () =>
  useQuery({
    queryKey: ['pool-status'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_pool_status');
      if (error) throw error;
      return data as unknown as PoolStatus;
    },
  });

export type MyCircle = { id: string; name: string; status: string; my_status: string; started_at: string | null; day: number; invite_deadline: string | null };

export const useMyCircles = () =>
  useQuery({
    queryKey: ['my-circles'],
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_my_circles');
      if (error) throw error;
      return (data ?? []) as unknown as MyCircle[];
    },
  });
