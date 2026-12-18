import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { List } from '@/components/List';
import { PersonRow, type PersonSummary } from '@/components/PersonRow';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SearchField } from '@/components/ui/SearchField';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { act } from '@/features/social/RelationActions';
import { useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { t } from '@/i18n';

type Friend = PersonSummary & { mutual_friends: number };
type Request = PersonSummary & { id: string; message: string | null; mutual_friends?: number };
export type Requests = { incoming: Request[]; outgoing: Request[] };
type Tab = 'friends' | 'incoming' | 'outgoing';

export default function Friends() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('friends');
  const [search, setSearch] = useState('');
  const friends = useRpc<Friend[]>('my_friends', { p_search: search }, { enabled: tab === 'friends' });
  const requests = useRpc<Requests>('my_friend_requests');
  useLive('friend_requests', ['my_friend_requests', 'my_friends']);
  useLive('friendships', ['my_friends', 'my_friend_requests']);
  useLive('notifications', ['my_friend_requests', 'my_friends']);
  const side = tab === 'outgoing' ? 'outgoing' : 'incoming';
  const list = { ...requests, data: requests.data?.[side], refetch: () => requests.refetch() };
  const count = requests.data?.incoming.length ?? 0;

  return (
    <Screen
      title={t('tabs.friends')}
      back={false}
      scroll={false}
      edges={{ bottom: false }}
      testID="screen-friends"
      right={<View style={{ flexDirection: 'row', alignItems: 'center' }}><NotificationBell /><IconButton icon="userAdd" label={t('invite.title')} onPress={() => router.push('/(main)/invite-friends' as never)} testID="btn-invite" /></View>}
    >
      <SegmentedControl<Tab>
        value={tab}
        onChange={setTab}
        segments={[
          { value: 'friends', label: t('social.friends') },
          { value: 'incoming', label: count ? t('social.requestsCount', { n: count }) : t('social.requests') },
          { value: 'outgoing', label: t('social.sent') },
        ]}
      />
      {tab === 'friends' ? (
        <>
          <SearchField placeholder={t('social.searchFriends')} onSearch={setSearch} />
          <List
            query={friends}
            keyOf={(f) => f.user_id}
            empty={{ icon: 'users', title: t('social.noFriends'), message: t('social.noFriendsMessage'), actionLabel: t('invite.title'), onAction: () => router.push('/(main)/invite-friends' as never) }}
            render={(f) => <PersonRow person={f} subtitle={f.mutual_friends ? t('discover.mutual', { n: f.mutual_friends }) : undefined} />}
          />
        </>
      ) : (
        <List
          query={list}
          keyOf={(r) => r.id}
          empty={tab === 'incoming' ? { icon: 'inbox', title: t('social.noIncoming') } : { icon: 'send', title: t('social.noOutgoing') }}
          render={(r) => (
            <View>
              <PersonRow
                person={r}
                subtitle={r.mutual_friends ? t('discover.mutual', { n: r.mutual_friends }) : undefined}
                trailing={
                  tab === 'incoming' ? (
                    <>
                      <IconButton icon="check" label={t('social.accept')} testID={`accept-${r.id}`} onPress={() => void act('respond_friend_request', { p_id: r.id, p_accept: true })} />
                      <IconButton icon="close" label={t('social.decline')} testID={`decline-${r.id}`} onPress={() => void act('respond_friend_request', { p_id: r.id, p_accept: false })} />
                    </>
                  ) : (
                    <Button title={t('common.cancel')} size="sm" variant="secondary" fullWidth={false} onPress={() => void act('cancel_friend_request', { p_id: r.id })} />
                  )
                }
              />
              {r.message ? (
                <Text variant="bodySmall" color="textSecondary">
                  “{r.message}”
                </Text>
              ) : null}
            </View>
          )}
        />
      )}
    </Screen>
  );
}
