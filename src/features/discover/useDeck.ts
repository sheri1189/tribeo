import { useCallback, useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { toast } from '@/components/ui/Toast';
import { call } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';
import type { Card, Section } from './model';

/** Filters in use. `null` until the saved default has been loaded. */
export const useFilters = create<{ filters: Record<string, unknown> | null; section: Section; setFilters: (f: Record<string, unknown>) => void; setSection: (s: Section) => void }>((set) => ({
  filters: null,
  section: 'recommended',
  setFilters: (filters) => set({ filters }),
  setSection: (section) => set({ section }),
}));

export async function loadSavedFilters(): Promise<void> {
  const { data } = await supabase.from('user_preferences').select('discovery_filters').maybeSingle();
  if (!useFilters.getState().filters) useFilters.getState().setFilters((data?.discovery_filters as Record<string, unknown>) ?? {});
}

const PAGE = 10;
type Local = { key: string; gone: string[]; back: Card[] };

/** The stack of suggested people: loads pages, records swipes, undoes a skip. */
export function useDeck() {
  const filters = useFilters((s) => s.filters);
  const section = useFilters((s) => s.section);
  const key = JSON.stringify([filters, section]);
  const query = useInfiniteQuery({
    queryKey: ['discover', key],
    enabled: !!filters,
    gcTime: 0,
    staleTime: Infinity,
    initialPageParam: [] as string[],
    queryFn: async ({ pageParam }) => {
      const r = await call<Card[]>('discover', { p_filters: { ...filters, section }, p_limit: PAGE, p_exclude: pageParam });
      if (!r.ok) throw new Error(r.message);
      return r.data;
    },
    getNextPageParam: (last, pages) => (last.length < PAGE ? undefined : pages.flat().map((c) => c.user_id)),
  });

  // Swiped-away and brought-back cards only apply to the filters they happened under.
  const [local, setLocal] = useState<Local>({ key, gone: [], back: [] });
  const mine = local.key === key ? local : { key, gone: [], back: [] };
  const change = useCallback((fn: (l: Local) => Partial<Local>) => setLocal((l) => {
    const base = l.key === key ? l : { key, gone: [], back: [] };
    return { ...base, ...fn(base) };
  }), [key]);

  const seen = new Set<string>();
  const cards = [...mine.back, ...(query.data?.pages.flat() ?? [])].filter((c) => {
    if (mine.gone.includes(c.user_id) || seen.has(c.user_id)) return false;
    seen.add(c.user_id);
    return true;
  });

  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  useEffect(() => {
    if (cards.length < 3 && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [cards.length, hasNextPage, isFetching, isError, fetchNextPage]);

  const remove = useCallback((userId: string) => change((l) => ({ gone: [...l.gone, userId], back: l.back.filter((c) => c.user_id !== userId) })), [change]);
  const restore = useCallback((card: Card) => change((l) => ({ gone: l.gone.filter((id) => id !== card.user_id), back: [card, ...l.back.filter((c) => c.user_id !== card.user_id)] })), [change]);

  const act = useCallback(
    async (card: Card, action: 'skipped' | 'saved') => {
      remove(card.user_id);
      const r = await call('record_interaction', { p_target: card.user_id, p_action: action });
      if (!r.ok) {
        restore(card);
        toast.error(r.message);
      }
    },
    [remove, restore],
  );

  const undo = useCallback(async () => {
    const r = await call<Card | null>('undo_skip');
    if (!r.ok) return toast.error(r.message);
    if (r.data) restore(r.data);
    else toast.error(t('discover.nothingToUndo'));
  }, [restore]);

  return { cards, loading: !filters || query.isPending, error: query.error, act, undo, remove, reload: () => query.refetch() };
}
