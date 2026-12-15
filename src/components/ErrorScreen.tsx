import React from 'react';
import { View } from 'react-native';
import { colors } from '@/theme/colors';
import { t } from '@/i18n';
import { EmptyState } from './ui/EmptyState';

/** Full-screen error boundary view with retry (Section 8.9). */
export function ErrorScreen({ error, retry }: { error?: Error; retry: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }} testID="error-screen">
      <EmptyState
        icon="error"
        tone="error"
        title={t('common.errorTitle')}
        message={error?.message && __DEV__ ? error.message : t('common.genericError')}
        actionLabel={t('common.retry')}
        onAction={retry}
      />
    </View>
  );
}
