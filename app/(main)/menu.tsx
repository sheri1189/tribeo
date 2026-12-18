import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { LanguageRow } from '@/components/LanguagePicker';
import { Button } from '@/components/ui/Button';
import type { IconName } from '@/components/ui/Icon';
import { ListItem } from '@/components/ui/ListItem';
import { Text } from '@/components/ui/Text';
import { signOut } from '@/features/auth/api';
import { useAuth } from '@/features/auth/useAuth';
import { t } from '@/i18n';

const EDIT: { step: string; icon: IconName }[] = [
  { step: 'basics', icon: 'name' },
  { step: 'photos', icon: 'camera' },
  { step: 'location', icon: 'city' },
  { step: 'interests', icon: 'sparkles' },
  { step: 'lifestyle', icon: 'compass' },
  { step: 'preferences', icon: 'safety' },
];

export default function Menu() {
  const router = useRouter();
  const account = useAuth((s) => s.account);
  const session = useAuth((s) => s.session);
  const go = (path: string) => router.push(path as never);

  return (
    <Screen title={t('menu.title')} testID="screen-menu">
      <View>
        <ListItem icon="face" title={t('menu.myProfile')} subtitle={account?.first_name ?? undefined} chevron testID="menu-profile"
          onPress={() => router.push({ pathname: '/(main)/profile/[id]', params: { id: session?.user.id } } as never)} />
        <ListItem icon="users" title={t('tribes.title')} chevron testID="menu-tribes" onPress={() => go('/(main)/tribes')} />
        <ListItem icon="bell" title={t('notifications.title')} chevron testID="menu-notifications" onPress={() => go('/(main)/notifications')} />
        <ListItem icon="phone" title={t('calls.historyTitle')} chevron testID="menu-calls" onPress={() => go('/(main)/calls')} />
        <ListItem icon="contacts" title={t('contacts.title')} chevron testID="menu-contacts" onPress={() => go('/(main)/contacts')} />
        <ListItem icon="share" title={t('invite.title')} chevron testID="menu-invite" onPress={() => go('/(main)/invite-friends')} />
        <ListItem icon="heart" title={t('saved.title')} chevron testID="menu-saved" onPress={() => go('/(main)/saved')} />
        <ListItem icon="block" title={t('social.blockedTitle')} chevron testID="menu-blocked" onPress={() => go('/(main)/blocked')} />
        <ListItem icon="calendar" title={t('planner.title')} chevron testID="menu-planner" onPress={() => go('/(main)/planner')} />
        <ListItem icon="safety" title={t('safety.title')} chevron testID="menu-safety" onPress={() => go('/(main)/safety')} />
        <ListItem icon="bellRing" title={t('notifications.settingsTitle')} chevron testID="menu-notif-settings" onPress={() => go('/(main)/notification-settings')} />
        <ListItem icon="settings" title={t('settings.title')} chevron testID="menu-settings" onPress={() => go('/(main)/settings')} />
        <ListItem icon="key" title={t('account.title')} chevron testID="menu-account" onPress={() => go('/(main)/account')} />
      </View>
      <View>
        <Text variant="h3">{t('menu.edit')}</Text>
        {EDIT.map((e) => (
          <ListItem key={e.step} icon={e.icon} title={t(`menu.step.${e.step}`)} chevron testID={`edit-${e.step}`}
            onPress={() => router.push({ pathname: `/(onboarding)/${e.step}`, params: { from: 'edit' } } as never)} />
        ))}
      </View>
      <LanguageRow />
      <Button title={t('buttons.logOut')} variant="secondary" leadingIcon="leave" onPress={() => void signOut()} />
    </Screen>
  );
}
