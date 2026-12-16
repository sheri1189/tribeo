import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { FormField } from '@/components/ui/FormField';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { PasswordStrength } from '@/components/ui/PasswordStrength';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { confirm } from '@/components/ui/Dialog';
import { toast } from '@/components/ui/Toast';
import { useAppForm } from '@/lib/form/useAppForm';
import { useFormChain } from '@/lib/form/useFormChain';
import { changePasswordSchema, type ChangePasswordValues } from '@/features/auth/schemas';
import { changePassword, signOut } from '@/features/auth/api';
import { removeMyFiles } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';

export default function Security() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const form = useAppForm<ChangePasswordValues>(changePasswordSchema, { defaultValues: { currentPassword: '', password: '', confirmPassword: '' } });
  const chain = useFormChain(['currentPassword', 'password', 'confirmPassword']);
  const pw = form.watch('password');

  const submit = form.handleSubmit(async (v) => {
    setBusy(true);
    const r = await changePassword(v.currentPassword, v.password);
    setBusy(false);
    if (!r.ok) {
      if (r.field === 'currentPassword' || r.field === 'password') form.setError(r.field, { message: r.message });
      else toast.error(r.message);
      return;
    }
    form.reset();
    toast.success(t('auth.passwordChanged'));
  }, chain.onInvalid);

  const signOutAll = async () => {
    if (await confirm({ title: t('auth.signOutAllConfirm'), message: t('auth.signOutAllBody'), confirmLabel: t('auth.signOutAll'), icon: 'leave' })) await signOut('global');
  };

  const deleteAccount = async () => {
    const ok = await confirm({ title: t('auth.deleteAccountTitle'), message: t('auth.deleteAccountBody'), confirmLabel: t('auth.deleteAccount'), destructive: true, icon: 'trash', typeToConfirm: t('auth.deleteWord') });
    if (!ok) return;
    // Files first: once the account is gone nobody is left who can remove them from the app.
    const { error } = await removeMyFiles().then(() => supabase.rpc('delete_account'), (e: Error) => ({ error: e }));
    if (error) toast.error(t('common.genericError'));
    else await signOut();
  };

  return (
    <AuthLayout title={t('profile.security')} onBack={() => router.back()} testID="screen-security" footer={<Button leadingIcon="key" title={t('auth.changePassword')} loading={busy} onPress={submit} testID="btn-submit" />}>
      <SectionHeader title={t('auth.changePassword')} />
      <FormField control={form.control} name="currentPassword" component={PasswordInput} mode="login" label={t('forms.currentPassword.label')} placeholder={t('forms.currentPassword.placeholder')} autoComplete="current-password" {...chain.props('currentPassword')} />
      <FormField control={form.control} name="password" component={PasswordInput} mode="new" label={t('forms.newPassword.label')} autoComplete="new-password" {...chain.props('password')} />
      <PasswordStrength password={pw} />
      <FormField control={form.control} name="confirmPassword" component={PasswordInput} mode="new" label={t('forms.confirmPassword.label')} placeholder={t('forms.confirmPassword.placeholder')} autoComplete="new-password" {...chain.props('confirmPassword')} />
      <SectionHeader title={t('profile.account')} />
      <Card>
        <ListItem icon="leave" title={t('auth.signOutAll')} onPress={() => void signOutAll()} testID="li-signout-all" />
        <ListItem icon="trash" title={t('auth.deleteAccount')} destructive onPress={() => void deleteAccount()} testID="li-delete" />
      </Card>
    </AuthLayout>
  );
}
