import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { OTPInput } from '@/components/ui/OTPInput';
import { toast } from '@/components/ui/Toast';
import { resendEmailCode, verifyEmailCode } from '@/features/auth/api';
import { t } from '@/i18n';

/** `name@example.com` -> `na•••@example.com` */
export function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@');
  return `${user.slice(0, 2)}•••@${domain}`;
}

export default function VerifyEmail() {
  const router = useRouter();
  const { email = '' } = useLocalSearchParams<{ email: string }>();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const verify = async (value: string) => {
    setBusy(true);
    setError(undefined);
    const r = await verifyEmailCode(email, value);
    setBusy(false);
    if (r.ok) setDone(true);
    else setError(r.message);
  };

  const resend = async () => {
    const r = await resendEmailCode(email);
    if (!r.ok) toast.error(r.message);
    else toast.success(t('auth.checkInbox'));
  };

  return (
    <AuthLayout title={t('auth.checkInbox')} subtitle={t('auth.verifySub', { email: maskEmail(email) })} icon="email" testID="screen-verify-email">
      <OTPInput
        value={code}
        onChangeValue={setCode}
        onComplete={(v) => void verify(v)}
        error={error}
        loading={busy}
        success={done}
        onResend={() => void resend()}
        onChangeNumber={() => router.replace('/(auth)/sign-up')}
      />
    </AuthLayout>
  );
}
