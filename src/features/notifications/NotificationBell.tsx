import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { colors } from '@/theme/colors';
import { t } from '@/i18n';
import { syncAppBadge } from './push';

export function NotificationBell() {
  const router = useRouter();
  const unread = useRpc<number>('notification_unread_count', undefined, { refetchInterval: 30_000 });
  useLive('notifications', ['notification_unread_count', 'notifications_list']);
  const count = unread.data ?? 0;

  useEffect(() => {
    if (unread.data !== undefined) syncAppBadge(unread.data);
  }, [unread.data]);

  return (
    <View style={styles.wrap}>
      <IconButton
        icon="bell"
        label={t('notifications.title')}
        onPress={() => router.push('/(main)/notifications' as never)}
        testID="btn-notifications"
      />
      {count > 0 ? (
        <View pointerEvents="none" style={styles.badge} testID="notifications-unread-badge">
          <Text variant="caption" color="textOnPrimary" style={styles.badgeText}>
            {count > 99 ? '99+' : String(count)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: 4,
    end: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, lineHeight: 12, fontWeight: '700' },
});
