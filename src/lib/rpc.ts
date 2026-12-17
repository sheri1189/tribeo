import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';
import { queryClient } from './query/client';
import { reportError } from './monitoring';
import i18n, { t } from '@/i18n';

export type CallResult<T = unknown> = { ok: true; data: T } | { ok: false; code: string; field?: string; message: string };

export function errorText(code: string, field?: string): string {
  if (code === 'taken' && field === 'username') return t('forms.username.taken');
  return i18n.exists(`errors.${code}`) ? t(`errors.${code}`) : t('common.genericError');
}

/** Calls a server function and turns its stable error code into the field and message to show. */
export async function call<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<CallResult<T>> {
  const { data, error } = await supabase.rpc(fn, args);
  if (!error) return { ok: true, data: data as T };
  const code = error.message;
  const field = error.details || undefined;
  if (!i18n.exists(`errors.${code}`) && code !== 'taken') reportError(error);
  return { ok: false, code, field, message: errorText(code, field) };
}

/** Cached read through a server function. The key starts with the function name, so `refresh(fn)` reloads it. */
export function useRpc<T>(fn: string, args?: Record<string, unknown>, options: { enabled?: boolean; refetchInterval?: number } = {}) {
  return useQuery({
    queryKey: [fn, args ?? {}],
    queryFn: async () => {
      const { data, error } = await supabase.rpc(fn, args);
      if (error) throw new Error(error.message);
      return data as T;
    },
    ...options,
  });
}

export const refresh = (...fns: string[]) => Promise.all(fns.map((fn) => queryClient.invalidateQueries({ queryKey: [fn] })));
