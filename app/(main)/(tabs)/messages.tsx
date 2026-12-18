import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { List } from '@/components/List';
import { PersonAvatar } from '@/components/PersonRow';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SearchField } from '@/components/ui/SearchField';
import { useSignedUrl } from '@/features/onboarding/photos';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import type { Conversation } from '@/features/chat/types';
import { formatTime } from '@/lib/format';
import { useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';

function GroupAvatar({ picture, title }: { picture: string | null; title: string | null }) {
  const uri = useSignedUrl('media', picture ?? undefined);
  return <Avatar uri={uri} name={title} />;
}

export default function Messages() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const chats = useRpc<Conversation[]>('my_conversations', { p_search: search }, { refetchInterval: 30_000 });
  useLive('messages', ['my_conversations']);
  useLive('conversation_members', ['my_conversations']);

  return (
    <Screen title={t('tabs.messages')} back={false} scroll={false} edges={{ bottom: false }} testID="screen-messages"
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <NotificationBell />
          <IconButton icon="phone" label={t('calls.historyTitle')} onPress={() => router.push('/(main)/calls' as never)} testID="btn-call-history" />
          <IconButton icon="plus" label={t('chat.newGroup')} onPress={() => router.push('/(main)/chat/new-group' as never)} testID="btn-new-group" />
        </View>
      }>
      <SearchField onSearch={setSearch} />
      <List
        query={chats}
        keyOf={(c) => c.id}
        empty={{ icon: 'chat', title: t('chat.noChats'), message: t('chat.noChatsMessage') }}
        render={(c) => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {c.other ? <PersonAvatar person={c.other} /> : <GroupAvatar picture={c.picture} title={c.title} />}
            <View style={{ flex: 1 }}>
              <ListItem
                testID={`chat-${c.id}`}
                title={c.title ?? ''}
                subtitle={c.last ? `${c.last.mine ? t('chat.you') : c.kind === 'direct' ? '' : `${c.last.sender ?? ''}: `}${c.last.text || t(`chat.kind.${c.last.kind}`)} · ${formatTime(c.last.at)}` : undefined}
                trailing={c.unread ? <Badge label={String(c.unread)} /> : undefined}
                onPress={() => router.push({ pathname: '/(main)/chat/[id]', params: { id: c.id } } as never)}
              />
            </View>
          </View>
        )}
      />
    </Screen>
  );
}
