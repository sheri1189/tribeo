import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Icon, type IconName } from '@/components/ui/Icon';
import { colors } from '@/theme/colors';
import { fontFamily } from '@/theme/typography';
import { PushPrimer } from '@/features/notifications/PushPrimer';
import { t } from '@/i18n';

const tabIcon = (name: IconName) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return (
      <View style={[styles.tab, focused && styles.tabOn]}>
        <Icon name={name} size={22} color={focused ? 'primary' : 'textMuted'} />
      </View>
    );
  };

export default function MainLayout() {
  return (
    <>
    <PushPrimer />
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fontFamily.body, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.circle'), tabBarIcon: tabIcon('tabCircle') }} />
      <Tabs.Screen name="today" options={{ title: t('tabs.today'), tabBarIcon: tabIcon('tabToday') }} />
      <Tabs.Screen name="thread" options={{ title: t('tabs.thread'), tabBarIcon: tabIcon('tabThread') }} />
      <Tabs.Screen name="season" options={{ title: t('tabs.season'), tabBarIcon: tabIcon('tabJourney') }} />
      <Tabs.Screen name="me" options={{ title: t('tabs.me'), tabBarIcon: tabIcon('tabMe') }} />
    </Tabs>
    </>
  );
}

const styles = StyleSheet.create({
  tab: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.primarySoft },
});
