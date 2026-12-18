import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';
import { mapAuthError, signOut, type ApiResult } from './api';

const done: ApiResult = { ok: true, data: undefined };
const fail = (message: string, field?: string): { ok: false; message: string; field?: string } => ({ ok: false, message, field });

/** Accounts created with Google only have no password to re-enter. */
export const hasPassword = (providers: unknown): boolean => !Array.isArray(providers) || providers.includes('email');

/** Proves the person holding the phone knows the password before a sensitive change. */
async function checkPassword(password: string): Promise<ApiResult> {
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  if (!email) return fail(t('common.genericError'));
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? fail(t('auth.wrongCurrent'), 'currentPassword') : done;
}

export async function changeEmail(email: string, password: string): Promise<ApiResult> {
  const check = await checkPassword(password);
  if (!check.ok) return check;
  const { error } = await supabase.auth.updateUser({ email: email.trim().toLowerCase() });
  if (!error) return done;
  const m = mapAuthError(error);
  return fail(m.message, m.field);
}

export async function deactivate(reason: string, note: string): Promise<ApiResult> {
  const { error } = await supabase.rpc('deactivate_account', { p_reason: reason, p_note: note.trim() || null });
  if (error) return fail(t('common.genericError'));
  await signOut('global');
  return done;
}

export type SessionItem = {
  id: string;
  user_agent: string | null;
  ip: string | null;
  created_at: string;
  updated_at: string;
  current: boolean;
};

export async function listSessions(): Promise<ApiResult<SessionItem[]>> {
  const { data, error } = await supabase.rpc('my_sessions');
  if (error) return fail(t('common.genericError'));
  return { ok: true, data: (data ?? []) as SessionItem[] };
}

export async function revokeSession(id: string): Promise<ApiResult> {
  const { error } = await supabase.rpc('revoke_session', { p_id: id });
  if (error) return fail(t('common.genericError'));
  return done;
}

/** `password` is null for accounts that don't have one. */
export async function deleteAccount(password: string | null): Promise<ApiResult> {
  if (password !== null) {
    const check = await checkPassword(password);
    if (!check.ok) return check;
  }
  const { error } = await supabase.rpc('request_account_deletion');
  if (error) return fail(t('common.genericError'));
  await signOut('global');
  return done;
}
