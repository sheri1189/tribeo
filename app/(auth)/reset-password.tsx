import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { FormField } from '@/components/ui/FormField';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { PasswordStrength } from '@/components/ui/PasswordStrength';
import { Button } from '@/components/ui/Button';
import { Banner } from '@/components/ui/Banner';
import { toast } from '@/components/ui/Toast';
import { useAppForm } from '@/lib/form/useAppForm';
import { useFormChain } from '@/lib/form/useFormChain';
import { resetSchema, type ResetValues } from '@/features/auth/schemas';
import { consumeRecoveryUrl, updatePassword, signOut } from '@/features/auth/api';
import { useAuth } from '@/features/auth/useAuth';
import { t } from '@/i18n';

export default function ResetPassword() {
  const router = useRouter();
  const url = Linking.useURL();
  const setRecovering = useAuth((s) => s.setRecovering);
  const hasSession = useAuth((s) => !!s.session);
  const [state, setState] = useState<'checking' | 'ready' | 'expired'>('checking');
  const [busy, setBusy] = useState(false);
  const form = useAppForm<ResetValues>(resetSchema, { defaultValues: { password: '', confirmPassword: '' } });
  const chain = useFormChain(['password', 'confirmPassword']);
  const password = form.watch('password');

  useEffect(() => {
    setRecovering(true);
    return () => setRecovering(false);
  }, [setRecovering]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      if (url && /access_token|code=|error/.test(url)) {
        const r = await consumeRecoveryUrl(url);
        if (alive) setState(r.ok ? 'ready' : 'expired');
      } else if (hasSession) setState('ready');
      else if (url !== null) setState('expired');
    })();
    return () => {
      alive = false;
    };
  }, [url, hasSession]);

  const submit = form.handleSubmit(async (v) => {
    setBusy(true);
    const r = await updatePassword(v.password);
    setBusy(false);
    if (!r.ok) {
      if (r.field === 'password') form.setError('password', { message: r.message });
      else toast.error(r.message);
      return;
    }
    toast.success(t('auth.resetDone'));
    setRecovering(false);
    await signOut('local');
    router.replace('/(auth)/sign-in');
  }, chain.onInvalid);

  return (
    <AuthLayout
      title={t('auth.resetTitle')}
      subtitle={t('auth.resetSub')}
      icon="password"
      back={false}
      testID="screen-reset"
      footer={
        state === 'expired' ? (
          <Button leadingIcon="retry" title={t('auth.sendLink')} onPress={() => router.replace('/(auth)/forgot-password')} testID="btn-request-new" />
        ) : (
          <Button leadingIcon="key" title={t('auth.resetCta')} loading={busy} disabled={state !== 'ready'} onPress={submit} testID="btn-submit" />
        )
      }
    >
      {state === 'expired' ? <Banner tone="error" message={t('auth.resetExpired')} /> : null}
      <FormField control={form.control} name="password" component={PasswordInput} mode="new" label={t('forms.newPassword.label')} autoComplete="new-password" {...chain.props('password')} />
      <PasswordStrength password={password} />
      <FormField control={form.control} name="confirmPassword" component={PasswordInput} mode="new" label={t('forms.confirmPassword.label')} placeholder={t('forms.confirmPassword.placeholder')} autoComplete="new-password" {...chain.props('confirmPassword')} />
    </AuthLayout>
  );
}
