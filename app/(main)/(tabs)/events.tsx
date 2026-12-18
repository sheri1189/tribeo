import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { List } from '@/components/List';
import { Badge } from '@/components/ui/Badge';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SearchField } from '@/components/ui/SearchField';
import { eventLine, type EventCard } from '@/features/events/model';
import { useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { t } from '@/i18n';

const TABS = ['discover', 'going', 'hosting', 'invites', 'past'];

const STATUS_TONE: Record<string, 'primary' | 'success' | 'warning' | 'danger' | 'muted'> = {
  active: 'success',
  full: 'warning',
  draft: 'muted',
  completed: 'muted',
  cancelled: 'danger',
  expired: 'muted',
};

export default function Events() {
  const router = useRouter();
  const [tab, setTab] = useState('discover');
  const [search, setSearch] = useState('');
  const events = useRpc<EventCard[]>('events_list', { p_tab: tab, p_search: search });
  useLive('events', ['events_list']);
  useLive('event_attendees', ['events_list']);
  useLive('event_invitations', ['events_list']);
  useLive('event_waitlist', ['events_list']);

  return (
    <Screen title={t('tabs.events')} back={false} scroll={false} edges={{ bottom: false }} testID="screen-events"
      right={<View style={{ flexDirection: 'row', alignItems: 'center' }}><NotificationBell /><IconButton icon="plus" label={t('events.create')} onPress={() => router.push('/(main)/events/form' as never)} testID="btn-new-event" /></View>}>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {TABS.map((x) => <Chip key={x} testID={`events-${x}`} label={t(`events.tab.${x}`)} selected={x === tab} onPress={() => setTab(x)} />)}
        </ScrollView>
      </View>
      <SearchField onSearch={setSearch} />
      <List query={events} keyOf={(e) => e.id} empty={{ icon: 'calendar', title: t('events.none') }}
        render={(e) => (
          <ListItem
            icon="calendar"
            title={e.title}
            subtitle={[e.category, eventLine(e)].filter(Boolean).join(' · ')}
            trailing={<Badge label={t(`events.status.${e.status}`)} tone={STATUS_TONE[e.status] ?? 'primary'} />}
            chevron
            onPress={() => router.push({ pathname: '/(main)/events/[id]', params: { id: e.id } } as never)}
          />
        )} />
    </Screen>
  );
}
