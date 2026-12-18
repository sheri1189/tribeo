import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { List } from '@/components/List';
import { PersonAvatar } from '@/components/PersonRow';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { Text } from '@/components/ui/Text';
import { formatSeconds } from '@/components/ui/VoicePlayer';
import type { CallHistoryItem } from '@/features/calls/model';
import { formatDateTime } from '@/lib/format';
import { useRpcInfinite } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';

const PAGE_SIZE = 30;

export default function CallHistoryScreen() {
  const router = useRouter();
  const historyQuery = useRpcInfinite<CallHistoryItem>('call_history', PAGE_SIZE);
  const items = useMemo(() => {
    const seen = new Set<string>();
    return (historyQuery.data?.pages.flat() ?? []).filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [historyQuery.data]);
  const history = { ...historyQuery, data: items };
  useLive('call_sessions', ['call_history']);

  const loadMore = () => {
    if (historyQuery.hasNextPage && !historyQuery.isFetchingNextPage) void historyQuery.fetchNextPage();
  };

  const callBack = (item: CallHistoryItem, kind: 'voice' | 'video') => {
    router.push({ pathname: '/(main)/call', params: { conversation: item.conversation_id, kind } } as never);
  };

  return (
    <Screen title={t('calls.historyTitle')} scroll={false} edges={{ bottom: false }} testID="screen-calls">
      <List
        query={history}
        keyOf={(item) => item.id}
        empty={{ icon: 'phone', title: t('calls.emptyTitle'), message: t('calls.emptyBody') }}
        onEndReached={loadMore}
        render={(item) => {
          const stateLabel = item.missed
            ? t('calls.missed')
            : item.status === 'rejected'
              ? t('calls.status.rejected')
              : item.duration_seconds > 0
                ? formatSeconds(item.duration_seconds)
                : t(`calls.direction.${item.direction}`);
          return (
            <View style={styles.row} testID={`call-item-${item.id}`}>
              {item.peer ? <PersonAvatar person={item.peer} /> : <Avatar name={item.title} />}
              <View style={styles.flex}>
                <ListItem
                  title={item.title ?? item.peer?.first_name ?? t(`calls.${item.kind}`)}
                  subtitle={`${t(`calls.direction.${item.direction}`)} · ${stateLabel} · ${formatDateTime(item.created_at)}`}
                  onPress={() => router.push({ pathname: '/(main)/chat/[id]', params: { id: item.conversation_id } } as never)}
                  trailing={
                    <View style={styles.actions}>
                      <Icon name={item.kind === 'video' ? 'video' : 'phone'} size={16} color={item.missed ? 'danger' : 'textMuted'} />
                      <IconButton icon="phone" label={t('calls.voice')} onPress={() => callBack(item, 'voice')} />
                      <IconButton icon="video" label={t('calls.video')} onPress={() => callBack(item, 'video')} />
                    </View>
                  }
                />
                {item.participants_count > 2 ? (
                  <Text variant="caption" color="textMuted">
                    {t('chat.members', { n: item.participants_count })}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
