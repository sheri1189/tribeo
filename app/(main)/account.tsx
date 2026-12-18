import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { changePassword, signOut } from '@/features/auth/api';
import { changeEmail, deactivate, deleteAccount, hasPassword, listSessions, revokeSession, type SessionItem } from '@/features/auth/account';
import { changePasswordSchema, emailSchema, type ChangePasswordValues } from '@/features/auth/schemas';
import { useAuth } from '@/features/auth/useAuth';
import { StateView } from '@/components/StateView';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { confirm } from '@/components/ui/Dialog';
import { FormField } from '@/components/ui/FormField';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { PasswordStrength } from '@/components/ui/PasswordStrength';
import { SelectField } from '@/components/ui/SelectField';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { formatDateTime } from '@/lib/format';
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

const sessionLabel = (ua: string | null) => {
  if (!ua) return t('account.unknownDevice');
  if (/iphone|ipad|ios/i.test(ua)) return 'iOS';
  if (/android/i.test(ua)) return 'Android';
  if (/macintosh|windows|linux/i.test(ua)) return t('account.webDevice');
  return ua.slice(0, 32);
};

function SessionsCard() {
  const query = useQuery<SessionItem[]>({
    queryKey: ['my_sessions'],
    queryFn: async () => {
      const r = await listSessions();
      if (!r.ok) throw new Error(r.message);
      return r.data;
    },
  });

  const revoke = async (s: SessionItem) => {
    const ok = await confirm({
      title: t('account.revokeSessionTitle'),
      message: t('account.revokeSessionBody'),
      confirmLabel: t('account.revokeSession'),
      destructive: true,
      icon: 'device',
    });
    if (!ok) return;
    const r = await revokeSession(s.id);
    if (!r.ok) return toast.error(r.message);
    if (s.current) {
      await signOut('local');
      return;
    }
    toast.success(t('account.sessionRevoked'));
    await query.refetch();
  };

  return (
    <Card testID="card-sessions">
      <Text variant="h3">{t('account.sessions')}</Text>
      <StateView
        loading={query.isPending}
        error={query.error}
        empty={!query.isPending && !(query.data?.length ?? 0)}
        emptyProps={{ icon: 'device', title: t('account.noSessions') }}
        onRetry={() => void query.refetch()}
        skeleton={<SkeletonList count={2} />}
      >
        <View style={styles.list}>
          {(query.data ?? []).map((s) => (
            <ListItem
              key={s.id}
              icon="device"
              title={sessionLabel(s.user_agent)}
              subtitle={[formatDateTime(s.updated_at), s.ip].filter(Boolean).join(' · ')}
              trailing={
                s.current ? (
                  <Badge label={t('account.currentSession')} tone="success" />
                ) : (
                  <IconButton
                    icon="close"
                    label={t('account.revokeSession')}
                    onPress={() => void revoke(s)}
                    testID={`revoke-session-${s.id}`}
                  />
                )
              }
            />
          ))}
        </View>
      </StateView>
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
      <SessionsCard />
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

const styles = StyleSheet.create({ list: { gap: 4 } });
