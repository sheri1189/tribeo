import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { OTPInput } from '@/components/ui/OTPInput';
import { toast } from '@/components/ui/Toast';
import { sendPhoneOtp, verifyPhoneOtp } from '@/features/auth/api';
import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { t } from '@/i18n';

export default function OtpScreen() {
  const router = useRouter();
  const { phone = '' } = useLocalSearchParams<{ phone: string }>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [ok, setOk] = useState(false);

  const verify = async (c: string) => {
    setBusy(true);
    setError(undefined);
    const r = await verifyPhoneOtp(phone, c);
    setBusy(false);
    if (!r.ok) {
      setError(r.message);
      setCode('');
      return;
    }
    setOk(true); // root router continues to the age gate
  };

  const resend = async () => {
    const p = parsePhoneNumberFromString(phone);
    if (!p?.country) return;
    const r = await sendPhoneOtp({ country: p.country, national: p.nationalNumber });
    if (r.ok) toast.success(t('auth.codeSent'));
    else toast.error(r.message);
  };

  return (
    <AuthLayout title={t('auth.otpTitle')} subtitle={t('auth.otpSub', { phone })} icon="phone" testID="screen-otp">
      <OTPInput value={code} onChangeValue={setCode} onComplete={verify} error={error} loading={busy} success={ok} onResend={resend} onChangeNumber={() => router.back()} />
    </AuthLayout>
  );
}
