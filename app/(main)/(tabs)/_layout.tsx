import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/components/ui/Icon';
import { call } from '@/lib/rpc';
import { colors } from '@/theme/colors';
import { t } from '@/i18n';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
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
    </Tabs>
  );
}
