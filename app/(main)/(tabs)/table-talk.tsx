import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { List } from '@/components/List';
import { Card } from '@/components/ui/Card';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { talkLine, type TableTalkCard } from '@/features/tabletalk/model';
import { useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';

type Stats = Record<'total' | 'active' | 'completed' | 'expired' | 'reached' | 'views' | 'interested' | 'joined', number>;

export default function TableTalks() {
  const router = useRouter();
  const [tab, setTab] = useState('live');
  const talks = useRpc<TableTalkCard[]>('table_talks_feed', { p_tab: tab }, { refetchInterval: 30_000 });
  const stats = useRpc<Stats>('table_talk_dashboard', undefined, { enabled: tab === 'mine' });
  useLive('notifications', ['table_talks_feed']);
  return (
    <Screen title={t('tabs.tableTalk')} back={false} scroll={false} edges={{ bottom: false }} testID="screen-table-talk"
      right={<IconButton icon="plus" label={t('talk.create')} onPress={() => router.push('/(main)/table-talk/new' as never)} testID="btn-new-talk" />}>
      <SegmentedControl options={[{ value: 'live', label: t('talk.live') }, { value: 'mine', label: t('talk.mine') }]} value={tab} onChange={setTab} />
      <List query={talks} keyOf={(x) => x.id} empty={{ icon: 'food', title: t('talk.none') }}
        header={tab === 'mine' && stats.data ? (
          <Card>
            {(Object.keys(stats.data) as (keyof Stats)[]).map((k) => <Text key={k} variant="bodySmall">{`${t(`talk.stats.${k}`)}: ${stats.data[k]}`}</Text>)}
          </Card>
        ) : undefined}
        render={(x) => (
          <ListItem icon="food" title={x.message} subtitle={`${x.host.first_name ?? ''} · ${talkLine(x)}`} chevron
            onPress={() => router.push({ pathname: '/(main)/table-talk/[id]', params: { id: x.id } } as never)} />
        )} />
    </Screen>
  );
}
