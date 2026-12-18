import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';
import { TERMS_VERSION } from '@/lib/constants';
import { unregisterPushDevice } from '@/features/notifications/push';
import { parseAuthUrl } from './authUrl';

export type ApiResult<T = void> = { ok: true; data: T } | { ok: false; message: string; field?: string };
const fail = (message: string, field?: string): { ok: false; message: string; field?: string } => ({ ok: false, message, field });

/** Maps Supabase auth errors to human, blame-free copy. Never reveals whether an email exists on login. */
export function mapAuthError(e: { message?: string; code?: string; status?: number } | null | undefined): { message: string; field?: string } {
  const m = (e?.message ?? '').toLowerCase();
  const c = e?.code ?? '';
  if (c === 'invalid_credentials' || m.includes('invalid login')) return { message: t('auth.invalidCredentials') };
  if (c === 'user_already_exists' || m.includes('already registered') || m.includes('already been registered')) return { message: t('forms.email.taken'), field: 'email' };
  if (c === 'weak_password') return { message: t('password.reqLetter') + ' · ' + t('password.reqNumber'), field: 'password' };
  if (c === 'otp_expired' || m.includes('token has expired')) return { message: t('auth.resetExpired') };
  if (c === 'email_not_confirmed' || m.includes('not confirmed')) return { message: t('auth.checkInbox'), field: 'unconfirmed' };
  if (c === 'over_request_rate_limit' || c === 'over_email_send_rate_limit' || e?.status === 429) return { message: t('auth.rateLimited') };
  if (m.includes('network') || m.includes('fetch')) return { message: t('common.offline') };
  if (m.includes('provider') && (m.includes('not enabled') || m.includes('unsupported'))) return { message: t('auth.notConfigured', { provider: 'Google' }) };
  return { message: t('common.genericError') };
}

const callbackUrl = () => Linking.createURL('auth/callback');

export async function signUpEmail(v: { email: string; password: string }): Promise<ApiResult<{ needsConfirmation: boolean }>> {
  const { data, error } = await supabase.auth.signUp({
    email: v.email.trim().toLowerCase(),
    password: v.password,
    // The database records the consent timestamps itself when the account is created.
    options: { data: { accepted_terms: TERMS_VERSION }, emailRedirectTo: callbackUrl() },
  });
  if (error) {
    const m = mapAuthError(error);
    return fail(m.message, m.field);
  }
  // With "Confirm email" ON, Supabase returns a user but no session (and an empty identities list when already registered).
  if (data.user && (data.user.identities?.length ?? 1) === 0) return fail(t('forms.email.taken'), 'email');
  return { ok: true, data: { needsConfirmation: !data.session } };
}

/** 6-digit code from the confirmation email. Success creates the session. */
export async function verifyEmailCode(email: string, code: string): Promise<ApiResult> {
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'signup' });
  return error ? fail(t('otp.wrong')) : { ok: true, data: undefined };
}

export async function resendEmailCode(email: string): Promise<ApiResult> {
  const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: callbackUrl() } });
  return error ? fail(mapAuthError(error).message) : { ok: true, data: undefined };
}

export async function acceptConsents(): Promise<ApiResult> {
  const { error } = await supabase.rpc('accept_consents', { p_version: TERMS_VERSION });
  return error ? fail(mapAuthError(error).message) : { ok: true, data: undefined };
}

export async function signInEmail(v: { email: string; password: string }): Promise<ApiResult> {
  const { error } = await supabase.auth.signInWithPassword({ email: v.email.trim().toLowerCase(), password: v.password });
  if (error) {
    const m = mapAuthError(error);
    return fail(m.message, m.field);
  }
  return { ok: true, data: undefined };
}

export async function sendPasswordReset(email: string): Promise<ApiResult> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: Linking.createURL('reset-password') });
  // Same response whether or not the account exists (no account enumeration); only surface transport/rate errors.
  if (error && (error.status === 429 || error.message.toLowerCase().includes('network'))) return fail(mapAuthError(error).message);
  return { ok: true, data: undefined };
}

/** Consumes the recovery deep link and establishes a recovery session. */
export async function consumeRecoveryUrl(url: string): Promise<ApiResult> {
  const p = parseAuthUrl(url);
  if (p.error) return fail(t('auth.resetExpired'));
  if (p.accessToken && p.refreshToken) {
    const { error } = await supabase.auth.setSession({ access_token: p.accessToken, refresh_token: p.refreshToken });
    return error ? fail(t('auth.resetExpired')) : { ok: true, data: undefined };
  }
  if (p.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(p.code);
    return error ? fail(t('auth.resetExpired')) : { ok: true, data: undefined };
  }
  return fail(t('auth.resetExpired'));
}

export async function updatePassword(password: string): Promise<ApiResult> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return fail(mapAuthError(error).message, error.code === 'weak_password' ? 'password' : undefined);
  return { ok: true, data: undefined };
}

/** Change password with re-authentication against the current one. */
export async function changePassword(current: string, next: string): Promise<ApiResult> {
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  if (!email) return fail(t('common.genericError'));
  const re = await supabase.auth.signInWithPassword({ email, password: current });
  if (re.error) return fail(t('auth.wrongCurrent'), 'currentPassword');
  return updatePassword(next);
}

/** OAuth through Supabase + the system browser. Until the provider is configured in the dashboard this returns a friendly error. */
export async function signInWithGoogle(): Promise<ApiResult> {
  const notReady = () => fail(t('auth.notConfigured', { provider: 'Google' }));
  try {
    const redirectTo = callbackUrl();
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
    if (error || !data.url) return notReady();
    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type !== 'success') return fail('');
    const p = parseAuthUrl(res.url);
    if (p.error) return notReady();
    if (p.accessToken && p.refreshToken) await supabase.auth.setSession({ access_token: p.accessToken, refresh_token: p.refreshToken });
    else if (p.code) await supabase.auth.exchangeCodeForSession(p.code);
    return { ok: true, data: undefined };
  } catch {
    return notReady();
  }
}

export const signOut = async (scope: 'local' | 'global' = 'local') => {
  await unregisterPushDevice();
  return supabase.auth.signOut({ scope });
};
