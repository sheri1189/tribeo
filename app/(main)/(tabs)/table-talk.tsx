import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { List } from '@/components/List';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatTile } from '@/components/ui/StatTile';
import { TableTalkCard } from '@/features/tabletalk/TableTalkCard';
import { type TableTalkCardData, type TableTalkDashboardStats } from '@/features/tabletalk/model';
import { registerPushDevice } from '@/features/tabletalk/push';
import { useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { t } from '@/i18n';

const PAGE_SIZE = 30;

export default function TableTalks() {
  const router = useRouter();
  const [tab, setTab] = useState<'live' | 'mine'>('live');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const talks = useRpc<TableTalkCardData[]>(
    'table_talks_feed',
    { p_tab: tab, p_limit: limit, p_offset: 0 },
    { refetchInterval: 30_000 },
  );
  const stats = useRpc<TableTalkDashboardStats>('table_talk_dashboard', undefined, { enabled: tab === 'mine' });

  useLive('notifications', ['table_talks_feed']);
  useLive('table_talks', ['table_talks_feed', 'table_talk_dashboard']);
  useLive('table_talk_participants', ['table_talks_feed', 'table_talk_dashboard']);

  useEffect(() => {
    void registerPushDevice();
  }, []);

  const switchTab = (next: string) => {
    setTab(next === 'mine' ? 'mine' : 'live');
    setLimit(PAGE_SIZE);
  };

  const loadMore = () => {
    if (!talks.isRefetching && (talks.data?.length ?? 0) >= limit) {
      setLimit((n) => n + PAGE_SIZE);
    }
  };

  const header =
    tab === 'mine' && stats.data ? (
      <View style={styles.dashboardPreview}>
        <View style={styles.tiles}>
          <StatTile icon="zap" value={String(stats.data.active)} label={t('talk.stats.active')} accent="success" />
          <StatTile icon="users" value={String(stats.data.reached)} label={t('talk.stats.reached')} accent="primary" />
          <StatTile icon="check" value={String(stats.data.joined)} label={t('talk.stats.joined')} accent="accent" />
          <StatTile icon="sparkles" value={`${stats.data.engagement_rate}%`} label={t('talk.stats.engagement')} accent="secondary" />
        </View>
        <Button
          title={t('talk.openDashboard')}
          leadingIcon="layers"
          variant="secondary"
          size="md"
          testID="btn-talk-dashboard"
          onPress={() => router.push('/(main)/table-talk/dashboard' as never)}
        />
      </View>
    ) : undefined;

  return (
    <Screen
      title={t('tabs.tableTalk')}
      back={false}
      scroll={false}
      edges={{ bottom: false }}
      testID="screen-table-talk"
      right={
        <View style={styles.headerActions}>
          <NotificationBell />
          <IconButton
            icon="layers"
            label={t('talk.dashboardTitle')}
            onPress={() => router.push('/(main)/table-talk/dashboard' as never)}
            testID="btn-talk-analytics"
          />
          <IconButton
            icon="plus"
            label={t('talk.create')}
            onPress={() => router.push('/(main)/table-talk/new' as never)}
            testID="btn-new-talk"
          />
        </View>
      }
    >
      <SegmentedControl
        segments={[
          { value: 'live', label: t('talk.live') },
          { value: 'mine', label: t('talk.mine') },
        ]}
        value={tab}
        onChange={switchTab}
      />
      <List
        query={talks}
        keyOf={(x) => x.id}
        empty={{
          icon: 'food',
          title: tab === 'mine' ? t('talk.noneMine') : t('talk.none'),
          actionLabel: t('talk.create'),
          onAction: () => router.push('/(main)/table-talk/new' as never),
        }}
        header={header}
        onEndReached={loadMore}
        render={(x) => (
          <TableTalkCard
            item={x}
            onPress={() => router.push({ pathname: '/(main)/table-talk/[id]', params: { id: x.id } } as never)}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  dashboardPreview: { gap: 12, marginBottom: 8 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
