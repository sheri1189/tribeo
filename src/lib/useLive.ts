import { useEffect } from 'react';
import { supabase } from './supabase';
import { refresh } from './rpc';

export function useLive(table: string, fns: string[], filter?: string) {
  const key = fns.join(',');
  useEffect(() => {
    const channel = supabase
      .channel(`live:${table}:${filter ?? 'all'}:${key}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter }, () => void refresh(...key.split(',')))
      .subscribe();
    return () => void supabase.removeChannel(channel);
  }, [table, key, filter]);
}
