import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';
import { queryClient } from './query/client';
import { reportError } from './monitoring';
import i18n, { t } from '@/i18n';

export type CallResult<T = unknown> =
  { ok: true; data: T } | { ok: false; code: string; field?: string; message: string };

export function errorText(code: string, field?: string): string {
  if (code === 'taken' && field === 'username') return t('forms.username.taken');
  return i18n.exists(`errors.${code}`) ? t(`errors.${code}`) : t('common.genericError');
}

/** Calls a server function and turns its stable error code into the field and message to show. */
const NO_DELIVERY_TRIGGER = new Set([
  'mark_notification_read',
  'mark_all_notifications_read',
  'delete_notification',
  'save_notification_settings',
  'register_push_device',
  'unregister_push_device',
  'heartbeat_call',
  'mark_read',
  'set_notification_locale',
  'register_voip_token',
  'register_fcm_token',
  'unregister_fcm_token',
  'unregister_voip_token',
]);

export async function call<T = unknown>(
  fn: string,
  args?: Record<string, unknown>,
): Promise<CallResult<T>> {
  const { data, error } = await supabase.rpc(fn, args);
  if (!error) {
    if (!NO_DELIVERY_TRIGGER.has(fn)) {
      void import('@/features/notifications/push')
        .then((m) => m.triggerNotificationDelivery())
        .catch(() => undefined);
    }
    return { ok: true, data: data as T };
  }
  const code = error.message;
  const field = error.details || undefined;
  if (!i18n.exists(`errors.${code}`) && code !== 'taken') reportError(error);
  return { ok: false, code, field, message: errorText(code, field) };
}

/** Cached read through a server function. The key starts with the function name, so `refresh(fn)` reloads it. */
export function useRpc<T>(
  fn: string,
  args?: Record<string, unknown>,
  options: { enabled?: boolean; refetchInterval?: number } = {},
) {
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

export const refresh = (...fns: string[]) =>
  Promise.all(fns.map((fn) => queryClient.invalidateQueries({ queryKey: [fn] })));

export function useRpcInfinite<T>(
  fn: string,
  pageSize = 30,
  options: { enabled?: boolean; refetchInterval?: number } = {},
) {
  return useInfiniteQuery({
    queryKey: [fn, { pageSize }],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc(fn, { p_limit: pageSize, p_offset: pageParam });
      if (error) throw new Error(error.message);
      return data as T[];
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length >= pageSize ? allPages.length * pageSize : undefined,
    ...options,
  });
}
