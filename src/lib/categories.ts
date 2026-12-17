import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';

export function useCategories(kind: 'event' | 'table_talk' | 'tribe' | 'support') {
  const q = useQuery({
    queryKey: ['categories', kind],
    staleTime: 3_600_000,
    queryFn: async () => (await supabase.from('categories').select('id,name').eq('kind', kind).order('name')).data ?? [],
  });
  return (q.data ?? []).map((c) => ({ value: c.id as string, label: c.name as string }));
}
