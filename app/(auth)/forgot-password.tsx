import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { FormField } from '@/components/ui/FormField';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { toast } from '@/components/ui/Toast';
import { useAppForm } from '@/lib/form/useAppForm';
import { forgotSchema, type ForgotValues } from '@/features/auth/schemas';
import { sendPasswordReset } from '@/features/auth/api';
import { t } from '@/i18n';

export default function ForgotPassword() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useAppForm<ForgotValues>(forgotSchema, { defaultValues: { email: '' } });

  const submit = form.handleSubmit(async (v) => {
    setBusy(true);
    const r = await sendPasswordReset(v.email);
    setBusy(false);
    if (!r.ok) toast.error(r.message);
    else setSentTo(v.email);
  });

  if (sentTo) {
    return (
      <AuthLayout title="" back={false} testID="screen-forgot-sent" footer={<Button leadingIcon="chevronLeft" title={t('auth.backToLogin')} onPress={() => router.replace('/(auth)/sign-in')} testID="btn-back-login" />}>
        <View style={{ marginTop: 40 }}>
          <EmptyState icon="email" title={t('auth.checkInbox')} message={t('auth.checkInboxSub', { email: sentTo })} />
        </View>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      title={t('auth.forgotTitle')}
      subtitle={t('auth.forgotSub')}
      icon="password"
      testID="screen-forgot"
      footer={<Button leadingIcon="email" title={t('auth.sendLink')} loading={busy} onPress={submit} testID="btn-submit" />}
    >
      <FormField control={form.control} name="email" label={t('forms.email.label')} placeholder={t('forms.email.placeholder')} icon="email" keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} normalize={(v) => v.trim().toLowerCase()} returnKeyType="done" onSubmitEditing={() => void submit()} />
    </AuthLayout>
  );
}
