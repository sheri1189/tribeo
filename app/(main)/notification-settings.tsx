import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { WhenField } from '@/components/form/WhenField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SelectField } from '@/components/ui/SelectField';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SOUNDS,
  type NotificationCategory,
  type NotificationPref,
  type NotificationSettings,
  type NotificationSettingsData,
} from '@/features/notifications/model';
import { call, refresh, useRpc } from '@/lib/rpc';
import { t } from '@/i18n';
import { formatDateTime } from '@/lib/format';

const deviceTimezone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

export default function NotificationSettingsScreen() {
  const query = useRpc<NotificationSettingsData>('get_notification_settings');
  return (
    <Screen title={t('notifications.settingsTitle')} testID="screen-notification-settings">
      <StateView
        loading={query.isPending}
        error={query.error}
        onRetry={() => void query.refetch()}
        skeleton={<SkeletonList count={4} />}
      >
        {query.data ? <SettingsForm data={query.data} /> : null}
      </StateView>
    </Screen>
  );
}

function SettingsForm({ data }: { data: NotificationSettingsData }) {
  const query = { data };
  const [prefs, setPrefs] = useState<NotificationPref[]>(() => {
    const byCat = new Map(data.preferences.map((p) => [p.category, p]));
    return NOTIFICATION_CATEGORIES.map(
      (category) => byCat.get(category) ?? { category, push: true, in_app: true, email: false },
    );
  });
  const [settings, setSettings] = useState<NotificationSettings>(() => ({
    sound_enabled: data.settings.sound_enabled,
    sound: data.settings.sound || 'default',
    quiet_from: data.settings.quiet_from ?? '22:00',
    quiet_to: data.settings.quiet_to ?? '07:00',
    timezone: data.settings.timezone && data.settings.timezone !== 'UTC' ? data.settings.timezone : deviceTimezone(),
  }));
  const [quietEnabled, setQuietEnabled] = useState(Boolean(data.settings.quiet_from && data.settings.quiet_to));
  const [busy, setBusy] = useState(false);

  const updatePref = (cat: NotificationCategory, patch: Partial<NotificationPref>) => {
    setPrefs((prev) => prev.map((p) => (p.category === cat ? { ...p, ...patch } : p)));
  };

  const save = async () => {
    setBusy(true);
    const payload = {
      preferences: prefs,
      settings: {
        sound_enabled: settings.sound_enabled,
        sound: settings.sound,
        quiet_from: quietEnabled ? (settings.quiet_from ?? '22:00') : null,
        quiet_to: quietEnabled ? (settings.quiet_to ?? '07:00') : null,
        timezone: settings.timezone || deviceTimezone(),
      },
    };
    const r = await call('save_notification_settings', { p: payload });
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    toast.success(t('notifications.settingsSaved'));
    await refresh('get_notification_settings');
  };

  const unmuteChat = async (id: string) => {
    const r = await call('mute_conversation', { p_id: id, p_hours: 0 });
    if (!r.ok) return toast.error(r.message);
    await refresh('get_notification_settings', 'my_conversations', 'get_conversation');
  };

  const unmuteTribe = async (id: string) => {
    const r = await call('mute_tribe', { p_id: id, p_muted: false });
    if (!r.ok) return toast.error(r.message);
    await refresh('get_notification_settings', 'get_tribe');
  };

  const soundOptions = NOTIFICATION_SOUNDS.map((value) => ({ value, label: t(`notifications.sounds.${value}`) }));

  return (
    <>
        <Card>
          <Text variant="h3">{t('notifications.soundSection')}</Text>
          <Switch
            testID="switch-notif-sound"
            label={t('notifications.soundEnabled')}
            value={settings.sound_enabled}
            onChange={(sound_enabled) => setSettings((s) => ({ ...s, sound_enabled }))}
          />
          {settings.sound_enabled ? (
            <SelectField
              testID="field-notif-sound"
              icon="bell"
              searchable={false}
              label={t('notifications.soundPicker')}
              options={soundOptions}
              value={settings.sound}
              onChangeValue={(sound) => setSettings((s) => ({ ...s, sound }))}
            />
          ) : null}
        </Card>

        <Card>
          <Text variant="h3">{t('notifications.quietHours')}</Text>
          <Switch
            testID="switch-quiet-hours"
            label={t('notifications.quietEnabled')}
            description={t('notifications.quietHint', { tz: settings.timezone })}
            value={quietEnabled}
            onChange={(on) => {
              setQuietEnabled(on);
              if (on && (!settings.quiet_from || !settings.quiet_to)) {
                setSettings((s) => ({ ...s, quiet_from: '22:00', quiet_to: '07:00' }));
              }
            }}
          />
          {quietEnabled ? (
            <View style={styles.row}>
              <View style={styles.half}>
                <WhenField
                  testID="field-quiet-from"
                  mode="time"
                  label={t('notifications.quietFrom')}
                  value={settings.quiet_from ?? '22:00'}
                  onChangeValue={(quiet_from) => setSettings((s) => ({ ...s, quiet_from }))}
                />
              </View>
              <View style={styles.half}>
                <WhenField
                  testID="field-quiet-to"
                  mode="time"
                  label={t('notifications.quietTo')}
                  value={settings.quiet_to ?? '07:00'}
                  onChangeValue={(quiet_to) => setSettings((s) => ({ ...s, quiet_to }))}
                />
              </View>
            </View>
          ) : null}
        </Card>

        <Text variant="h3">{t('notifications.categoriesTitle')}</Text>
        {prefs.map((p) => {
          const allOn = p.push || p.in_app || p.email;
          return (
            <Card key={p.category}>
              <Switch
                testID={`cat-${p.category}-all`}
                label={t(`notifications.category.${p.category}`)}
                value={allOn}
                onChange={(on) => updatePref(p.category, { push: on, in_app: on, email: on ? p.email : false })}
              />
              <View style={styles.channels}>
                <Switch
                  testID={`cat-${p.category}-push`}
                  label={t('notifications.channel.push')}
                  value={p.push}
                  onChange={(push) => updatePref(p.category, { push })}
                />
                <Switch
                  testID={`cat-${p.category}-inapp`}
                  label={t('notifications.channel.in_app')}
                  value={p.in_app}
                  onChange={(in_app) => updatePref(p.category, { in_app })}
                />
                <Switch
                  testID={`cat-${p.category}-email`}
                  label={t('notifications.channel.email')}
                  value={p.email}
                  onChange={(email) => updatePref(p.category, { email })}
                />
              </View>
            </Card>
          );
        })}

        <Button title={t('common.save')} leadingIcon="check" loading={busy} onPress={() => void save()} testID="btn-save-notif-settings" />

        <Text variant="h3">{t('notifications.mutedTitle')}</Text>
        {query.data?.muted_conversations.length || query.data?.muted_tribes.length ? (
          <View style={styles.mutedList}>
            {query.data.muted_conversations.map((c) => (
              <Card key={c.id}>
                <View style={styles.mutedRow}>
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{c.title ?? t('chat.title')}</Text>
                    <Text variant="caption" color="textMuted">
                      {t(`notifications.mutedKind.${c.kind}`)}
                      {c.muted_until && c.muted_until !== 'infinity'
                        ? ` · ${t('notifications.mutedUntil', { when: formatDateTime(c.muted_until) })}`
                        : ''}
                    </Text>
                  </View>
                  <Button title={t('chat.unmute')} leadingIcon="bell" variant="secondary" size="sm" onPress={() => void unmuteChat(c.id)} />
                </View>
              </Card>
            ))}
            {query.data.muted_tribes.map((tr) => (
              <Card key={tr.id}>
                <View style={styles.mutedRow}>
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{tr.name}</Text>
                    <Text variant="caption" color="textMuted">{t('notifications.mutedKind.tribe')}</Text>
                  </View>
                  <Button title={t('chat.unmute')} leadingIcon="bell" variant="secondary" size="sm" onPress={() => void unmuteTribe(tr.id)} />
                </View>
              </Card>
            ))}
          </View>
        ) : (
          <EmptyState icon="bell" title={t('notifications.noneMuted')} />
        )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  channels: { gap: 4, paddingStart: 12 },
  mutedList: { gap: 8 },
  mutedRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
});
