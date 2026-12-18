import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { LanguageRow } from '@/components/LanguagePicker';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import type { PrivacySettings } from '@/features/settings/model';
import { call, refresh, useRpc } from '@/lib/rpc';
import { setThemeChoice, themeChoice, type ThemeChoice } from '@/theme/mode';
import { t } from '@/i18n';

const SELECTS: { key: keyof PrivacySettings; options: string[] }[] = [
  { key: 'profile_visibility', options: ['everyone', 'friends', 'tribes'] },
  { key: 'distance_visibility', options: ['everyone', 'friends', 'hidden'] },
  { key: 'who_can_request', options: ['everyone', 'friends_of_friends', 'nobody'] },
  { key: 'who_can_message', options: ['everyone', 'friends', 'nobody'] },
  { key: 'who_can_follow', options: ['everyone', 'approval', 'nobody'] },
  { key: 'availability_visibility', options: ['private', 'friends', 'everyone'] },
];

const SWITCHES: (keyof PrivacySettings)[] = [
  'discoverable', 'show_online', 'show_last_seen', 'show_read_receipts', 'show_typing', 'contact_discovery',
];

export default function Settings() {
  const router = useRouter();
  const query = useRpc<PrivacySettings>('get_privacy_settings');
  const [edited, setEdited] = useState<PrivacySettings | null>(null);
  const form = edited ?? query.data ?? null;
  const setForm = setEdited;
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [theme, setTheme] = useState<ThemeChoice>(themeChoice());

  const save = async () => {
    if (!form) return;
    setBusy(true);
    const r = await call<PrivacySettings>('save_privacy_settings', { p: form });
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    if (r.data) setForm(r.data);
    await refresh('get_privacy_settings');
    toast.success(t('settings.saved'));
  };

  const exportData = async () => {
    setExporting(true);
    const r = await call<Record<string, unknown>>('export_my_data');
    setExporting(false);
    if (!r.ok || !r.data) return toast.error(r.ok ? t('common.genericError') : r.message);
    await Share.share({ title: t('settings.exportTitle'), message: JSON.stringify(r.data, null, 2) });
  };

  const pickTheme = (choice: ThemeChoice) => {
    setTheme(choice);
    void setThemeChoice(choice);
  };

  return (
    <Screen title={t('settings.title')} testID="screen-settings">
      <Card>
        <Text variant="h3">{t('settings.appearance')}</Text>
        <SegmentedControl
          testID="theme-picker"
          value={theme}
          onChange={pickTheme}
          segments={[
            { value: 'light', label: t('theme.light'), icon: 'sun' },
            { value: 'dark', label: t('theme.dark'), icon: 'moon' },
            { value: 'system', label: t('theme.system'), icon: 'device' },
          ]}
        />
        <LanguageRow />
      </Card>

      <StateView loading={query.isPending} error={query.error} onRetry={() => void query.refetch()}>
        {form ? (
          <Card>
            <Text variant="h3">{t('settings.privacy')}</Text>
            {SELECTS.map(({ key, options }) => (
              <SelectField
                key={key}
                testID={`privacy-${key}`}
                searchable={false}
                label={t(`settings.fields.${key}`)}
                options={options.map((value) => ({ value, label: t(`settings.options.${value}`) }))}
                value={String(form[key])}
                onChangeValue={(value) => setForm({ ...form, [key]: value })}
              />
            ))}
            {SWITCHES.map((key) => (
              <Switch
                key={key}
                testID={`privacy-${key}`}
                label={t(`settings.fields.${key}`)}
                value={Boolean(form[key])}
                onChange={(value) => setForm({ ...form, [key]: value })}
              />
            ))}
            <Button title={t('common.save')} leadingIcon="check" loading={busy} onPress={() => void save()} testID="btn-save-privacy" />
          </Card>
        ) : null}
      </StateView>

      <View>
        <ListItem icon="bellRing" title={t('notifications.settingsTitle')} chevron testID="settings-notifications"
          onPress={() => router.push('/(main)/notification-settings' as never)} />
        <ListItem icon="calendar" title={t('planner.title')} chevron testID="settings-planner"
          onPress={() => router.push('/(main)/planner' as never)} />
        <ListItem icon="safety" title={t('safety.title')} chevron testID="settings-safety"
          onPress={() => router.push('/(main)/safety' as never)} />
        <ListItem icon="block" title={t('social.blockedTitle')} chevron testID="settings-blocked"
          onPress={() => router.push('/(main)/blocked' as never)} />
        <ListItem icon="settings" title={t('account.title')} chevron testID="settings-account"
          onPress={() => router.push('/(main)/account' as never)} />
        <ListItem icon="download" title={t('settings.exportData')} subtitle={t('settings.exportHint')} chevron
          testID="settings-export" onPress={() => void exportData()} />
        {exporting ? <Text variant="caption">{t('settings.exporting')}</Text> : null}
      </View>
    </Screen>
  );
}
