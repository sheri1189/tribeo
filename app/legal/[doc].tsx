import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Text } from '@/components/ui/Text';
import { t } from '@/i18n';

export default function LegalDocument() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const key = doc === 'privacy' || doc === 'guidelines' ? doc : 'terms';
  return (
    <AuthLayout title={t(`legal.${key}.title`)} testID="screen-legal">
      <Text variant="body" color="textSecondary">{t(`legal.${key}.body`)}</Text>
    </AuthLayout>
  );
}
