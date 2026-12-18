import React, { useMemo } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { PersonAvatar } from '@/components/PersonRow';
import { Avatar } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Loader } from '@/components/ui/Loader';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import {
  notificationCopy,
  notificationDayGroup,
  notificationIcon,
  notificationRoute,
  type NotificationItem,
} from '@/features/notifications/model';
import { formatDateTime } from '@/lib/format';
import { call, refresh, useRpc, useRpcInfinite } from '@/lib/rpc';
import { confirm } from '@/components/ui/Dialog';
import { useLive } from '@/lib/useLive';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';

const PAGE_SIZE = 30;

type Row =
  | { rowType: 'header'; key: string; group: 'today' | 'yesterday' | 'earlier' }
  | { rowType: 'item'; key: string; item: NotificationItem };

export default function NotificationsInbox() {
  const router = useRouter();
  const query = useRpcInfinite<NotificationItem>('notifications_list', PAGE_SIZE, { refetchInterval: 30_000 });
  const unread = useRpc<number>('notification_unread_count');
  const items = useMemo(() => {
    const seen = new Set<string>();
    return (query.data?.pages.flat() ?? []).filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [query.data]);
  useLive('notifications', ['notifications_list', 'notification_unread_count']);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    let lastGroup: string | null = null;
    for (const item of items) {
      const group = notificationDayGroup(item.created_at);
      if (group !== lastGroup) {
        out.push({ rowType: 'header', key: `hdr:${group}`, group });
        lastGroup = group;
      }
      out.push({ rowType: 'item', key: item.id, item });
    }
    return out;
  }, [items]);

  const markRead = async (id: string) => {
    const r = await call('mark_notification_read', { p_id: id });
    if (!r.ok) toast.error(r.message);
    else await refresh('notifications_list', 'notification_unread_count');
  };

  const markAllRead = async () => {
    const r = await call('mark_all_notifications_read');
    if (!r.ok) toast.error(r.message);
    else {
      toast.success(t('notifications.allRead'));
      await refresh('notifications_list', 'notification_unread_count');
    }
  };

  const remove = async (id: string) => {
    const ok = await confirm({
      title: t('notifications.deleteTitle'),
      message: t('notifications.deleteBody'),
      confirmLabel: t('common.remove'),
      destructive: true,
      icon: 'trash',
    });
    if (!ok) return;
    const r = await call('delete_notification', { p_id: id });
    if (!r.ok) toast.error(r.message);
    else await refresh('notifications_list', 'notification_unread_count');
  };

  const open = async (item: NotificationItem) => {
    if (!item.read_at) await markRead(item.id);
    const dest = notificationRoute(item.type, item.data ?? {});
    if (dest) router.push(dest as never);
  };

  const loadMore = () => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  };

  const hasUnread = (unread.data ?? 0) > 0 || items.some((x) => !x.read_at);

  return (
    <Screen
      title={t('notifications.title')}
      scroll={false}
      edges={{ bottom: false }}
      testID="screen-notifications"
      right={
        <View style={styles.actions}>
          {hasUnread ? (
            <IconButton icon="check" label={t('notifications.markAllRead')} onPress={() => void markAllRead()} testID="btn-mark-all-read" />
          ) : null}
          <IconButton icon="settings" label={t('notifications.settingsTitle')} onPress={() => router.push('/(main)/notification-settings' as never)} testID="btn-notif-settings" />
        </View>
      }
    >
      <StateView
        loading={query.isPending}
        error={items.length ? null : query.error}
        onRetry={() => void query.refetch()}
        skeleton={<SkeletonList count={5} />}
      >
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          contentContainerStyle={styles.list}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.primary} colors={[colors.primary]} />}
          ListEmptyComponent={
            <EmptyState icon="bell" title={t('notifications.emptyTitle')} message={t('notifications.emptyBody')} testID="state-empty" />
          }
          ListFooterComponent={query.isFetchingNextPage && rows.length > 0 ? <Loader /> : undefined}
          renderItem={({ item: row }) => {
            if (row.rowType === 'header') {
              return (
                <Text variant="label" color="textMuted" style={styles.sectionTitle}>
                  {t(`notifications.group.${row.group}`)}
                </Text>
              );
            }
            const n = row.item;
            const copy = notificationCopy(n);
            const unread = !n.read_at;
            return (
              <Pressable
                style={[styles.card, unread && styles.unreadCard]}
                onPress={() => void open(n)}
                accessibilityRole="button"
                accessibilityLabel={copy.title}
                testID={`notif-${n.id}`}
              >
                {n.actor ? (
                  <PersonAvatar person={n.actor} size={42} />
                ) : (
                  <View style={styles.iconCircle}>
                    <Avatar name={copy.title} size={42} />
                    <View style={styles.miniIcon}>
                      <Icon name={notificationIcon(n.type, n.category)} size={12} color="textOnPrimary" />
                    </View>
                  </View>
                )}
                <View style={styles.body}>
                  <View style={styles.titleRow}>
                    <Text variant={unread ? 'bodyStrong' : 'body'} style={styles.flex} numberOfLines={1}>
                      {copy.title}
                    </Text>
                    {unread ? <View style={styles.dot} /> : null}
                  </View>
                  {copy.body ? (
                    <Text variant="bodySmall" color="textSecondary" numberOfLines={2}>
                      {copy.body}
                    </Text>
                  ) : null}
                  <Text variant="caption" color="textMuted">
                    {formatDateTime(n.created_at)}
                  </Text>
                </View>
                <IconButton icon="trash" label={t('common.remove')} onPress={() => void remove(n.id)} />
              </Pressable>
            );
          }}
        />
      </StateView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center' },
  list: { gap: 8, paddingBottom: 24 },
  sectionTitle: { marginTop: 8, marginBottom: 4 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unreadCard: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  iconCircle: { position: 'relative' },
  miniIcon: {
    position: 'absolute',
    end: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
});
