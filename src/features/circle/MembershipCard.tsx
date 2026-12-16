import React, { useState } from 'react';
import { View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { confirm } from '@/components/ui/Dialog';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { useSafetyActions } from '@/features/safety/api';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

const PAUSE_DAYS = [3, 7, 14];

/** Graceful exit: pause (up to 14 days) or step away, each behind a deliberate second step. */
export function MembershipCard({ circleId, paused }: { circleId: string; paused: boolean }) {
  const { pause, resume, leave } = useSafetyActions();
  const [open, setOpen] = useState(false);
  const fail = () => toast.error(t('common.genericError'));

  const onLeave = async () => {
    if (await confirm({ title: t('circle_membership.leaveConfirm'), message: t('circle_membership.leaveBody'), confirmLabel: t('circle_membership.leave'), destructive: true, icon: 'leave' }))
      leave.mutate(circleId, { onError: fail });
  };

  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <Text variant="bodyStrong">{t('circle_membership.title')}</Text>
        {paused ? <Text variant="caption" color="warning">{t('circle_membership.paused')}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {paused ? (
            <Button title={t('circle_membership.resume')} leadingIcon="play" size="sm" fullWidth={false} loading={resume.isPending} onPress={() => resume.mutate(circleId, { onError: fail })} testID="btn-resume" />
          ) : (
            <Button title={t('circle_membership.pause')} leadingIcon="pause" variant="secondary" size="sm" fullWidth={false} onPress={() => setOpen(true)} testID="btn-pause" />
          )}
          <Button title={t('circle_membership.leave')} leadingIcon="leave" variant="danger" size="sm" fullWidth={false} loading={leave.isPending} onPress={() => void onLeave()} testID="btn-leave" />
        </View>
      </View>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={t('circle_membership.pause')}>
        <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          <Text variant="body" color="textSecondary">{t('circle_membership.pauseBody')}</Text>
          {PAUSE_DAYS.map((n) => (
            <Button leadingIcon="pause" key={n} title={t('circle_membership.days', { n })} variant="secondary" onPress={() => { setOpen(false); pause.mutate({ circleId, days: n }, { onError: fail }); }} testID={`pause-${n}`} />
          ))}
        </View>
      </BottomSheet>
    </Card>
  );
}
