import React from 'react';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { EmptyState } from '@/components/ui/EmptyState';
import { t } from '@/i18n';

export default function Tab() {
  return (
    <ScreenContainer testID="screen-season">
      <EmptyState icon="circle" title={t('state.noCircleTitle')} message={t('state.noCircleBody')} />
    </ScreenContainer>
  );
}
