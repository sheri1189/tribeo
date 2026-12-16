import React, { useState } from 'react';
import { Controller } from 'react-hook-form';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { FormField } from '@/components/ui/FormField';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { PasswordStrength } from '@/components/ui/PasswordStrength';
import { Checkbox } from '@/components/ui/Checkbox';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { Divider } from '@/components/ui/Divider';
import { SocialButtons } from '@/features/auth/SocialButtons';
import { useAppForm } from '@/lib/form/useAppForm';
import { useFormChain } from '@/lib/form/useFormChain';
import { signUpSchema, type SignUpValues } from '@/features/auth/schemas';
import { signUpEmail } from '@/features/auth/api';
import { t } from '@/i18n';

export default function SignUp() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const form = useAppForm<SignUpValues>(signUpSchema, {
    defaultValues: { firstName: '', email: '', password: '', confirmPassword: '', terms: false as never, privacy: false as never, guidelines: false as never },
  });
  const chain = useFormChain(['firstName', 'email', 'password', 'confirmPassword']);
  const password = form.watch('password');

  const submit = form.handleSubmit(async (v) => {
    setBusy(true);
    const r = await signUpEmail(v);
    setBusy(false);
    if (!r.ok) {
      if (r.field === 'email' || r.field === 'password') form.setError(r.field, { message: r.message });
      else toast.error(r.message);
      return;
    }
    if (r.data.needsConfirmation) {
      toast.info(t('auth.checkEmailConfirm'));
      router.replace('/(auth)/sign-in');
    }
    // With a session the root router continues to the age gate automatically.
  }, chain.onInvalid);

  return (
    <AuthLayout
      title={t('auth.signUpTitle')}
      subtitle={t('auth.signUpSub')}
      testID="screen-sign-up"
      footer={<Button leadingIcon="userAdd" title={t('buttons.createAccount')} loading={busy} onPress={submit} testID="btn-submit" />}
    >
      <FormField control={form.control} name="firstName" label={t('forms.firstName.label')} placeholder={t('forms.firstName.placeholder')} helper={t('forms.firstName.helper')} icon="name" autoCapitalize="words" autoComplete="given-name" textContentType="givenName" {...chain.props('firstName')} />
      <FormField control={form.control} name="email" label={t('forms.email.label')} placeholder={t('forms.email.placeholder')} icon="email" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" autoCorrect={false} normalize={(v) => v.trim().toLowerCase()} {...chain.props('email')} />
      <FormField control={form.control} name="password" component={PasswordInput} mode="new" autoComplete="new-password" textContentType="newPassword" {...chain.props('password')} />
      <PasswordStrength password={password} />
      <FormField control={form.control} name="confirmPassword" component={PasswordInput} mode="new" label={t('forms.confirmPassword.label')} placeholder={t('forms.confirmPassword.placeholder')} autoComplete="new-password" {...chain.props('confirmPassword')} />
      {(['terms', 'privacy', 'guidelines'] as const).map((k) => (
        <Controller
          key={k}
          control={form.control}
          name={k}
          render={({ field, fieldState }) => (
            <Checkbox testID={`check-${k}`} checked={!!field.value} onChange={(v) => field.onChange(v as never)} label={t(k === 'terms' ? 'auth.acceptTerms' : k === 'privacy' ? 'auth.acceptPrivacy' : 'auth.acceptGuidelines')} error={fieldState.error?.message} />
          )}
        />
      ))}
      <Divider label={t('common.or')} />
      <SocialButtons />
      <Text variant="body" color="primary" align="center" onPress={() => router.replace('/(auth)/sign-in')} accessibilityRole="link">
        {t('auth.haveAccount')}
      </Text>
    </AuthLayout>
  );
}
