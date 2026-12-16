import React from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { confirm } from '@/components/ui/Dialog';
import { toast } from '@/components/ui/Toast';
import { useSafetyActions } from '@/features/safety/api';
import { reportTarget } from '@/features/safety/report';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

/** Report / Block for one circle-mate. The seat sheet closes first so the next modal can open. */
export function SeatActions({ userId, name, onDone }: { userId: string; name: string; onDone: () => void }) {
  const { block } = useSafetyActions();
  const onBlock = async () => {
    onDone();
    if (await confirm({ title: t('safety.blockConfirm', { name }), message: t('safety.blockBody'), confirmLabel: t('safety.block'), destructive: true, icon: 'block' }))
      block.mutate(userId, { onSuccess: () => toast.success(t('safety.blockedToast', { name })), onError: () => toast.error(t('common.genericError')) });
  };
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Button title={t('safety.report')} leadingIcon="report" variant="secondary" size="sm" fullWidth={false} onPress={() => { onDone(); reportTarget({ type: 'user', id: userId, userId }); }} testID="btn-report-member" />
      <Button title={t('safety.block')} leadingIcon="block" variant="danger" size="sm" fullWidth={false} onPress={() => void onBlock()} testID="btn-block-member" />
    </View>
  );
}
