import React from 'react';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { LanguageRow } from '@/components/LanguagePicker';
import { signOut } from '@/features/auth/api';
import { useAuth } from '@/features/auth/useAuth';
import { t } from '@/i18n';

export default function Home() {
  const account = useAuth((s) => s.account);
  return (
    <ScreenContainer testID="screen-home">
      <Text variant="h1" accessibilityRole="header">{t('home.title', { name: account?.first_name ?? '' })}</Text>
      <Text variant="body" color="textSecondary">{t('home.ready')}</Text>
      <LanguageRow />
      <Button title={t('buttons.logOut')} variant="secondary" leadingIcon="leave" onPress={() => void signOut()} />
    </ScreenContainer>
  );
}
