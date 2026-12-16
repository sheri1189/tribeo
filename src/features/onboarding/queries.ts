import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';

export const useCities = () =>
  useQuery({
    queryKey: ['cities'],
    staleTime: 3_600_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('cities').select('id,name,country,is_open,timezone').order('name');
      if (error) throw error;
      return data;
    },
  });

export const useInterestsCatalog = () =>
  useQuery({
    queryKey: ['interests-catalog'],
    staleTime: 3_600_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('interests_catalog').select('slug,label,category,sort').order('sort');
      if (error) throw error;
      return data;
    },
    select: (rows) => rows.map((r) => ({ ...r, label: t(`interests.${r.slug}`, { defaultValue: r.label }) })),
  });
