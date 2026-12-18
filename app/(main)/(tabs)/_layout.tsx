import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/components/ui/Icon';
import { takeInvite } from '@/features/social/invite';
import { call, useRpc } from '@/lib/rpc';
import { colors } from '@/theme/colors';
import { t } from '@/i18n';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const requests = useRpc<{ incoming: unknown[] }>('my_friend_requests', undefined, { refetchInterval: 60_000 });
  const chats = useRpc<{ unread: number }[]>('my_conversations', { p_search: '' }, { refetchInterval: 30_000 });
  const unread = chats.data?.reduce((n, c) => n + c.unread, 0);
  // An invitation opened before signing up is shown now.
  useEffect(() => {
    void takeInvite().then(async (token) => {
      if (!token) return;
      await call('mark_invitation_registered', { p_token: token });
      router.push(`/invite/${token}` as never);
    });
  }, [router]);
  // "Active recently" comes from this.
  useEffect(() => {
    void call('touch_activity');
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void call('touch_activity'));
    return () => sub.remove();
  }, []);

  const tab = (title: string, icon: IconName) => ({
    title,
    tabBarIcon: ({ focused }: { focused: boolean }) => <Icon name={icon} size={24} color={focused ? 'primary' : 'textMuted'} />,
  });

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.bgSoft, borderTopColor: colors.border, height: 60 + insets.bottom },
      }}
    >
      <Tabs.Screen name="index" options={tab(t('tabs.discover'), 'compass')} />
      <Tabs.Screen name="friends" options={{ ...tab(t('tabs.friends'), 'users'), tabBarBadge: requests.data?.incoming.length || undefined }} />
      <Tabs.Screen name="table-talk" options={tab(t('tabs.tableTalk'), 'food')} />
      <Tabs.Screen name="events" options={tab(t('tabs.events'), 'calendar')} />
      <Tabs.Screen name="messages" options={{ ...tab(t('tabs.messages'), 'chat'), tabBarBadge: unread || undefined }} />
    </Tabs>
  );
}
