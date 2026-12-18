import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { SkeletonList } from '@/components/ui/Skeleton';
import { StatTile } from '@/components/ui/StatTile';
import { Text } from '@/components/ui/Text';
import type { TableTalkDashboardStats } from '@/features/tabletalk/model';
import { useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';

export default function TableTalkDashboard() {
  const stats = useRpc<TableTalkDashboardStats>('table_talk_dashboard');
  useLive('table_talks', ['table_talk_dashboard']);
  useLive('table_talk_analytics', ['table_talk_dashboard']);
  useLive('table_talk_participants', ['table_talk_dashboard']);

  const d = stats.data;

  return (
    <Screen title={t('talk.dashboardTitle')} testID="screen-table-talk-dashboard">
      <StateView
        loading={stats.isPending}
        error={stats.error}
        empty={!stats.isPending && !d}
        emptyProps={{ icon: 'layers', title: t('talk.noneMine') }}
        onRetry={() => void stats.refetch()}
        skeleton={<SkeletonList count={3} />}
      >
        {d ? (
          <>
            <Banner tone="info" message={t('talk.dashboardAggregatedNote')} />

            <Text variant="h3">{t('talk.dashboardBroadcasts')}</Text>
            <View style={styles.grid}>
              <StatTile icon="layers" value={String(d.total)} label={t('talk.stats.total')} accent="primary" />
              <StatTile icon="zap" value={String(d.active)} label={t('talk.stats.active')} accent="success" />
              <StatTile icon="check" value={String(d.completed)} label={t('talk.stats.completed')} accent="accent" />
              <StatTile icon="hourglass" value={String(d.expired)} label={t('talk.stats.expired')} accent="warning" />
              <StatTile icon="close" value={String(d.cancelled)} label={t('talk.stats.cancelled')} accent="secondary" />
            </View>

            <Text variant="h3">{t('talk.dashboardReach')}</Text>
            <View style={styles.grid}>
              <StatTile icon="users" value={String(d.reached)} label={t('talk.stats.reached')} accent="primary" />
              <StatTile icon="eye" value={String(d.views)} label={t('talk.stats.views')} accent="secondary" />
              <StatTile icon="star" value={String(d.interested)} label={t('talk.stats.interested')} accent="warning" />
              <StatTile icon="userCheck" value={String(d.joined)} label={t('talk.stats.joined')} accent="success" />
              <StatTile icon="sparkles" value={`${d.engagement_rate}%`} label={t('talk.stats.engagement')} accent="accent" />
            </View>

            <Button
              title={t('common.retry')}
              leadingIcon="retry"
              variant="secondary"
              size="md"
              loading={stats.isRefetching}
              onPress={() => void stats.refetch()}
            />
          </>
        ) : null}
      </StateView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});

