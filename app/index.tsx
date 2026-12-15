import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { t } from '@/i18n';
import { Button, ScreenContainer, Text } from '@/components/ui';
import { APP_NAME } from '@/lib/constants';
import { devToolsEnabled } from '@/lib/env';

// Replaced by the auth/session router in Phase 2.
export default function Index() {
  return (
    <ScreenContainer>
      <View style={{ gap: 16, paddingTop: 48 }}>
        <Text variant="display">{APP_NAME}</Text>
        <Text color="textSecondary">Six compatible strangers. One daily ritual.</Text>
        {devToolsEnabled() ? <Button title={t('uikit.title')} onPress={() => router.push('/dev/ui-kit')} variant="secondary" /> : null}
      </View>
    </ScreenContainer>
  );
}
