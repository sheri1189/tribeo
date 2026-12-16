import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { paymentProvider, type Entitlements, type Price, type Product } from './provider';

export const useEntitlements = (circleId?: string) =>
  useQuery({
    queryKey: ['entitlements', circleId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_entitlements', { p_circle: circleId });
      if (error) throw error;
      return data as unknown as Entitlements;
    },
  });

export const usePricing = () =>
  useQuery({
    queryKey: ['pricing'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('pricing_for_me');
      if (error) throw error;
      return (data ?? []) as unknown as Price[];
    },
  });

export function usePurchase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { product: Product; seasonId?: string; mock: boolean }) => paymentProvider(i.mock).purchase(i.product, i.seasonId),
    onSuccess: () => void qc.invalidateQueries(),
  });
}
