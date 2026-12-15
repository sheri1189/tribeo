import React from 'react';
import { View } from 'react-native';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Icon } from '@/components/ui/Icon';
import { Badge } from '@/components/ui/Badge';
import { CircleRing } from '@/components/ui/CircleRing';
import { StateView } from '@/components/StateView';
import { useAuth } from '@/features/auth/useAuth';
import { usePoolStatus } from './usePool';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

/** "You're in the pool" — waiting state until matching forms a Circle. */
export function PoolScreen() {
  const q = usePoolStatus();
  const profile = useAuth((s) => s.profile);
  const s = q.data;
  const me = { id: 'me', name: profile?.first_name ?? '', avatarKey: profile?.avatar_key, isYou: true };
  const ghosts = Array.from({ length: 5 }, (_, i) => ({ id: `g${i}`, name: '?', avatarKey: undefined }));
  return (
    <ScreenContainer refreshing={q.isRefetching} onRefresh={() => void q.refetch()} testID="screen-pool">
      <StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()}>
        <View style={{ alignItems: 'center', marginVertical: spacing.xl }}>
          <CircleRing members={[me, ...ghosts]} size={240} />
        </View>
        <Text variant="h1" align="center">{t('onb.poolTitle')}</Text>
        <Text variant="body" color="textSecondary" align="center" style={{ marginTop: spacing.sm, marginBottom: spacing.xl }}>
          {s?.city_open === false ? t('onb.poolCityClosed', { city: s.city_name }) : t('onb.poolSub', { city: s?.city_name ?? '' })}
        </Text>
        {s?.in_pool ? (
          <Card>
            <View style={{ gap: spacing.md }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text variant="bodyStrong">{t('onb.poolCount', { n: s.pool_count ?? 0, target: s.pool_target ?? 60, city: s.city_name })}</Text>
                <Icon name="city" size={20} color="petal" />
              </View>
              <ProgressBar progress={Math.min(1, (s.pool_count ?? 0) / Math.max(1, s.pool_target ?? 60))} label={t('onb.poolCount', { n: s.pool_count ?? 0, target: s.pool_target ?? 60, city: s.city_name })} />
              {s.position ? <Badge label={t('onb.poolPosition', { n: s.position })} tone="primary" icon="time" /> : null}
            </View>
          </Card>
        ) : null}
        <Text variant="caption" color="textMuted" align="center" style={{ marginTop: spacing.lg }}>{t('onb.poolHint')}</Text>
      </StateView>
    </ScreenContainer>
  );
}
