import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { FormField } from '@/components/ui/FormField';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { Divider } from '@/components/ui/Divider';
import { Banner } from '@/components/ui/Banner';
import { SocialButtons } from '@/features/auth/SocialButtons';
import { useAppForm } from '@/lib/form/useAppForm';
import { useFormChain } from '@/lib/form/useFormChain';
import { signInSchema, type SignInValues } from '@/features/auth/schemas';
import { signInEmail } from '@/features/auth/api';
import { t } from '@/i18n';

export default function SignIn() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useAppForm<SignInValues>(signInSchema, { defaultValues: { email: '', password: '' } });
  const chain = useFormChain(['email', 'password']);

  const submit = form.handleSubmit(async (v) => {
    setBusy(true);
    setFormError(null);
    const r = await signInEmail(v);
    setBusy(false);
    if (r.ok) return;
    if (r.field === 'unconfirmed') router.push({ pathname: '/(auth)/verify-email', params: { email: v.email } });
    else setFormError(r.message);
    // On success the auth listener updates the store and the root router redirects.
  }, chain.onInvalid);

  return (
    <AuthLayout
      title={t('auth.logInTitle')}
      subtitle={t('auth.logInSub')}
      testID="screen-sign-in"
      footer={<Button leadingIcon="key" title={t('buttons.logIn')} loading={busy} onPress={submit} testID="btn-submit" />}
    >
      {formError ? <Banner tone="error" message={formError} testID="login-error" /> : null}
      <FormField control={form.control} name="email" label={t('forms.email.label')} placeholder={t('forms.email.placeholder')} icon="email" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" autoCorrect={false} normalize={(v) => v.trim().toLowerCase()} {...chain.props('email')} />
      <FormField control={form.control} name="password" component={PasswordInput} mode="login" autoComplete="current-password" textContentType="password" placeholder={t('forms.password.yours')} {...chain.props('password')} />
      <View style={{ alignItems: 'flex-end' }}>
        <Text variant="bodySmall" color="primary" onPress={() => router.push('/(auth)/forgot-password')} accessibilityRole="link" testID="link-forgot">
          {t('auth.forgot')}
        </Text>
      </View>
      <Divider label={t('common.or')} />
      <SocialButtons />
      <Text variant="body" color="primary" align="center" onPress={() => router.replace('/(auth)/sign-up')} accessibilityRole="link">
        {t('auth.noAccount')}
      </Text>
    </AuthLayout>
  );
}
