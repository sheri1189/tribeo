import React, { useState } from 'react';
import { Controller } from 'react-hook-form';
import { View } from 'react-native';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Checkbox } from '@/components/ui/Checkbox';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { useAppForm } from '@/lib/form/useAppForm';
import { z } from 'zod';
import { useAuth } from '@/features/auth/useAuth';
import { supabase } from '@/lib/supabase';
import { signOut } from '@/features/auth/api';
import { TERMS_VERSION } from '@/lib/constants';
import { t } from '@/i18n';

const must = () => z.literal(true, { error: () => t('auth.mustAccept') });
const schema = z.object({ terms: must(), privacy: must(), guidelines: must() });
type Values = z.infer<typeof schema>;

export default function Terms() {
  const refresh = useAuth((s) => s.refresh);
  const [busy, setBusy] = useState(false);
  const form = useAppForm<Values>(schema, { defaultValues: { terms: false as never, privacy: false as never, guidelines: false as never } });

  const submit = form.handleSubmit(async () => {
    setBusy(true);
    const { error } = await supabase.rpc('record_consent', { p_terms_version: TERMS_VERSION });
    if (error) {
      setBusy(false);
      toast.error(t('common.genericError'));
      return;
    }
    await refresh();
    setBusy(false);
  });

  return (
    <AuthLayout
      title={t('auth.termsTitle')}
      subtitle={t('auth.termsSub')}
      icon="shield"
      testID="screen-terms"
      onBack={() => void signOut()}
      footer={<Button leadingIcon="check" title={t('auth.termsCta')} loading={busy} onPress={submit} testID="btn-submit" />}
    >
      <Card>
        <Text variant="body" color="textSecondary">
          {t('auth.termsBody')}
        </Text>
      </Card>
      <View style={{ gap: 12 }}>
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
      </View>
    </AuthLayout>
  );
}
