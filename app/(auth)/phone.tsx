import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { FormField } from '@/components/ui/FormField';
import { PhoneInput, initialPhone } from '@/components/ui/PhoneInput';
import { Button } from '@/components/ui/Button';
import { toast } from '@/components/ui/Toast';
import { useAppForm } from '@/lib/form/useAppForm';
import { phoneSchema, type PhoneFormValues } from '@/features/auth/schemas';
import { sendPhoneOtp } from '@/features/auth/api';
import { t } from '@/i18n';

export default function PhoneScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const form = useAppForm<PhoneFormValues>(phoneSchema, { defaultValues: { phone: initialPhone() } });

  const submit = form.handleSubmit(async (v) => {
    setBusy(true);
    const r = await sendPhoneOtp(v.phone);
    setBusy(false);
    if (!r.ok) {
      if (r.field === 'phone') form.setError('phone', { message: r.message });
      else toast.error(r.message);
      return;
    }
    router.push({ pathname: '/(auth)/otp', params: { phone: r.data.e164 } });
  });

  return (
    <AuthLayout
      title={t('auth.phoneTitle')}
      subtitle={t('auth.phoneSub')}
      icon="phone"
      testID="screen-phone"
      footer={<Button leadingIcon="send" title={t('auth.sendCode')} loading={busy} onPress={submit} testID="btn-submit" />}
    >
      <FormField control={form.control} name="phone" component={PhoneInput} label={t('forms.phone.label')} placeholder={t('forms.phone.placeholder')} helper={t('forms.phone.helper')} returnKeyType="done" onSubmitEditing={() => void submit()} />
    </AuthLayout>
  );
}
