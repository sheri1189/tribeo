import React from 'react';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { signOut } from '@/features/auth/api';
import { useAuth } from '@/features/auth/useAuth';
import { t } from '@/i18n';

export default function Restricted() {
  const status = useAuth((s) => s.profile?.status);
  return (
    <ScreenContainer testID="screen-restricted">
      <EmptyState icon="shield" title={t('safety.restrictedTitle')} message={t(status === 'banned' ? 'safety.bannedBody' : 'safety.suspendedBody')} />
      <Button title={t('buttons.logOut')} variant="secondary" leadingIcon="leave" onPress={() => void signOut()} />
    </ScreenContainer>
  );
}
