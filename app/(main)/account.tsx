import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { changePassword, signOut } from '@/features/auth/api';
import { changeEmail, deactivate, deleteAccount, hasPassword } from '@/features/auth/account';
import { changePasswordSchema, emailSchema, type ChangePasswordValues } from '@/features/auth/schemas';
import { useAuth } from '@/features/auth/useAuth';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { confirm } from '@/components/ui/Dialog';
import { FormField } from '@/components/ui/FormField';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { PasswordStrength } from '@/components/ui/PasswordStrength';
import { SelectField } from '@/components/ui/SelectField';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { useAppForm } from '@/lib/form/useAppForm';
import { t } from '@/i18n';

const REASONS = ['break', 'privacy', 'not_useful', 'safety', 'other'] as const;

function PasswordCard() {
  const [busy, setBusy] = useState(false);
  const form = useAppForm<ChangePasswordValues>(changePasswordSchema, { defaultValues: { currentPassword: '', password: '', confirmPassword: '' } });
  const password = form.watch('password');
  const submit = form.handleSubmit(async (v) => {
    setBusy(true);
    const r = await changePassword(v.currentPassword, v.password);
    setBusy(false);
    if (r.ok) {
      form.reset();
      return toast.success(t('account.passwordChanged'));
    }
    if (r.field === 'currentPassword' || r.field === 'password') form.setError(r.field, { message: r.message });
    else toast.error(r.message);
  });
  return (
    <Card>
      <Text variant="h3">{t('account.changePassword')}</Text>
      <FormField control={form.control} name="currentPassword" component={PasswordInput} label={t('forms.currentPassword.label')} placeholder={t('forms.password.yours')} />
      <FormField control={form.control} name="password" component={PasswordInput} mode="new" label={t('forms.newPassword.label')} />
      <PasswordStrength password={password} />
      <FormField control={form.control} name="confirmPassword" component={PasswordInput} mode="new" label={t('forms.confirmPassword.label')} placeholder={t('forms.confirmPassword.placeholder')} />
      <Button title={t('common.save')} leadingIcon="check" size="md" loading={busy} onPress={submit} testID="btn-password" />
    </Card>
  );
}

function EmailCard() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const valid = emailSchema.safeParse(email);
    const next = {
      email: valid.success ? undefined : valid.error.issues[0]?.message,
      password: password ? undefined : t('forms.required'),
    };
    setErrors(next);
    if (next.email || next.password) return;
    setBusy(true);
    const r = await changeEmail(email, password);
    setBusy(false);
    if (r.ok) {
      setEmail('');
      setPassword('');
      return toast.success(t('account.emailSent'));
    }
    if (r.field === 'currentPassword') setErrors({ password: r.message });
    else setErrors({ email: r.message });
  };
  return (
    <Card>
      <Text variant="h3">{t('account.changeEmail')}</Text>
      <TextField testID="field-new-email" icon="email" label={t('account.newEmail')} placeholder={t('forms.email.placeholder')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} value={email} onChangeValue={setEmail} error={errors.email} />
      <PasswordInput testID="field-email-password" label={t('forms.currentPassword.label')} placeholder={t('forms.password.yours')} value={password} onChangeValue={setPassword} error={errors.password} />
      <Button title={t('common.save')} leadingIcon="check" size="md" loading={busy} onPress={() => void submit()} testID="btn-email" />
    </Card>
  );
}

function DeactivateCard() {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!reason) return setError(t('forms.required'));
    setError(undefined);
    if (!(await confirm({ title: t('account.deactivate'), message: t('account.deactivateBody'), destructive: true }))) return;
    setBusy(true);
    const r = await deactivate(reason, note);
    setBusy(false);
    if (!r.ok) toast.error(r.message);
  };
  return (
    <Card>
      <Text variant="h3">{t('account.deactivate')}</Text>
      <SelectField testID="field-reason" searchable={false} icon="info" label={t('account.reason')} placeholder={t('forms.relationship.placeholder')} options={REASONS.map((value) => ({ value, label: t(`account.reasons.${value}`) }))} value={reason} onChangeValue={setReason} error={error} />
      <TextArea testID="field-note" maxLength={300} label={t('common.optional', { label: t('account.note') })} value={note} onChangeValue={setNote} />
      <Button title={t('account.deactivate')} leadingIcon="leave" variant="secondary" size="md" loading={busy} onPress={() => void submit()} testID="btn-deactivate" />
    </Card>
  );
}

function DeleteCard({ needsPassword }: { needsPassword: boolean }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (needsPassword && !password) return setError(t('forms.required'));
    setError(undefined);
    if (!(await confirm({ title: t('account.delete'), message: t('account.deleteBody'), destructive: true, typeToConfirm: 'DELETE' }))) return;
    setBusy(true);
    const r = await deleteAccount(needsPassword ? password : null);
    setBusy(false);
    if (r.ok) return;
    if (r.field === 'currentPassword') setError(r.message);
    else toast.error(r.message);
  };
  return (
    <Card>
      <Text variant="h3">{t('account.delete')}</Text>
      <Banner tone="warning" message={t('account.deleteBody')} />
      {needsPassword ? <PasswordInput testID="field-delete-password" label={t('forms.currentPassword.label')} placeholder={t('forms.password.yours')} value={password} onChangeValue={setPassword} error={error} /> : null}
      <Button title={t('account.delete')} leadingIcon="trash" variant="danger" size="md" loading={busy} onPress={() => void submit()} testID="btn-delete" />
    </Card>
  );
}

export default function Account() {
  const router = useRouter();
  const needsPassword = hasPassword(useAuth((s) => s.session?.user.app_metadata.providers));
  const logOutAll = async () => {
    if (await confirm({ title: t('buttons.logOutAll'), icon: 'leave' })) await signOut('global');
  };
  return (
    <AuthLayout title={t('account.title')} testID="screen-account" onBack={() => (router.canGoBack() ? router.back() : router.replace('/(main)' as never))}>
      <Button title={t('buttons.logOut')} leadingIcon="leave" variant="secondary" onPress={() => void signOut()} />
      <Button title={t('buttons.logOutAll')} leadingIcon="device" variant="secondary" onPress={() => void logOutAll()} testID="btn-logout-all" />
      {needsPassword ? (
        <>
          <PasswordCard />
          <EmailCard />
        </>
      ) : null}
      <DeactivateCard />
      <DeleteCard needsPassword={needsPassword} />
    </AuthLayout>
  );
}
