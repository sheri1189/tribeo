import React, { useState } from 'react';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { FormField } from '@/components/ui/FormField';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { Button } from '@/components/ui/Button';
import { toast } from '@/components/ui/Toast';
import { useAppForm } from '@/lib/form/useAppForm';
import { dobSchema, type DobValues } from '@/features/auth/schemas';
import { useAuth } from '@/features/auth/useAuth';
import { supabase } from '@/lib/supabase';
import { signOut } from '@/features/auth/api';
import { t } from '@/i18n';

export default function AgeGate() {
  const refresh = useAuth((s) => s.refresh);
  const [busy, setBusy] = useState(false);
  const form = useAppForm<DobValues>(dobSchema, { defaultValues: { dob: '' } });

  const submit = form.handleSubmit(async (v) => {
    setBusy(true);
    const { error } = await supabase.rpc('set_date_of_birth', { p_dob: v.dob });
    if (error) {
      setBusy(false);
      if (error.message.includes('underage')) form.setError('dob', { message: t('forms.dob.underage') });
      else toast.error(t('common.genericError'));
      return;
    }
    await refresh(); // root router moves on
    setBusy(false);
  });

  return (
    <AuthLayout
      title={t('auth.ageTitle')}
      subtitle={t('auth.ageSub')}
      icon="birthday"
      testID="screen-age-gate"
      onBack={() => void signOut()}
      footer={<Button leadingIcon="calendar" title={t('auth.ageCta')} loading={busy} onPress={submit} testID="btn-submit" />}
    >
      <FormField control={form.control} name="dob" component={DatePickerField} label={t('forms.dob.label')} placeholder={t('forms.dob.placeholder')} helper={t('forms.dob.helper')} />
    </AuthLayout>
  );
}
