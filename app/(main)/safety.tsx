import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { ImageField } from '@/components/form/ImageField';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { SelectField } from '@/components/ui/SelectField';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { toast } from '@/components/ui/Toast';
import type { SafetyHome } from '@/features/settings/model';
import { formatDateTime } from '@/lib/format';
import { call, refresh, useRpc } from '@/lib/rpc';
import { t } from '@/i18n';

const SUPPORT_CATEGORIES = ['account', 'safety', 'bug', 'idea', 'other'] as const;

export default function Safety() {
  const router = useRouter();
  const query = useRpc<SafetyHome>('safety_home');
  const data = query.data;
  const [appeal, setAppeal] = useState('');
  const [appealShot, setAppealShot] = useState('');
  const [category, setCategory] = useState<string>('other');
  const [message, setMessage] = useState('');
  const [supportShot, setSupportShot] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = () => refresh('safety_home');

  const submitAppeal = async () => {
    if (!appeal.trim()) return toast.error(t('safety.messageRequired'));
    setBusy(true);
    const r = await call('submit_appeal', { p: { message: appeal.trim(), screenshot_path: appealShot } });
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    setAppeal('');
    setAppealShot('');
    await reload();
    toast.success(t('safety.appealSent'));
  };

  const submitSupport = async () => {
    if (!message.trim()) return toast.error(t('safety.messageRequired'));
    setBusy(true);
    const r = await call('submit_support', {
      p: {
        category, message: message.trim(), screenshot_path: supportShot,
        app_version: Constants.expoConfig?.version ?? '',
        device: Platform.OS,
      },
    });
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    setMessage('');
    setSupportShot('');
    await reload();
    toast.success(t('safety.supportSent'));
  };

  return (
    <Screen title={t('safety.title')} testID="screen-safety">
      <StateView loading={query.isPending} error={query.error} onRetry={() => void query.refetch()}>
        {data ? (
          <View style={{ gap: 16 }}>
            <Card>
              <Text variant="h3">{t('safety.verification')}</Text>
              <ListItem
                icon="verified"
                title={t(`safety.verificationStatus.${data.verification.status}`)}
                subtitle={data.verification.reason ?? t('safety.verificationHint')}
              />
              <ListItem
                icon="block"
                title={t('social.blockedTitle')}
                subtitle={t('safety.blockedCount', { count: data.blocked_count })}
                chevron
                testID="safety-blocked"
                onPress={() => router.push('/(main)/blocked' as never)}
              />
            </Card>

            {data.restrictions.length ? (
              <Card>
                <Text variant="h3">{t('safety.restrictions')}</Text>
                {data.restrictions.map((item) => (
                  <ListItem
                    key={item.id}
                    icon="warning"
                    title={t(`safety.actions.${item.action}`)}
                    subtitle={[item.reason, item.expires_at ? t('safety.until', { date: formatDateTime(item.expires_at) }) : null].filter(Boolean).join(' · ')}
                  />
                ))}
              </Card>
            ) : (
              <Banner tone="info" message={t('safety.noRestrictions')} />
            )}

            <Card>
              <Text variant="h3">{t('safety.appeal')}</Text>
              <Text variant="caption">{t('safety.appealHint')}</Text>
              <TextArea testID="appeal-message" label={t('safety.message')} placeholder={t('safety.appealPlaceholder')}
                value={appeal} onChangeValue={setAppeal} maxLength={2000} />
              <ImageField testID="appeal-screenshot" label={t('common.optional', { label: t('report.screenshot') })}
                value={appealShot} onChangeValue={setAppealShot} bucket="reports" aspect={[3, 4]} />
              <Button title={t('safety.sendAppeal')} leadingIcon="scale" loading={busy} onPress={() => void submitAppeal()} testID="btn-appeal" />
              {data.appeals.map((item) => (
                <ListItem key={item.id} icon="scale" title={item.message}
                  subtitle={[formatDateTime(item.created_at), item.resolution].filter(Boolean).join(' · ')}
                  trailing={<Badge label={t(`safety.status.${item.status}`)} />} />
              ))}
            </Card>

            <Card>
              <Text variant="h3">{t('safety.myReports')}</Text>
              {data.reports.length ? data.reports.map((item) => (
                <ListItem key={item.id} icon="report" title={t(`options.reportReason.${item.reason}`)}
                  subtitle={[formatDateTime(item.created_at), item.resolution].filter(Boolean).join(' · ')}
                  trailing={<Badge label={t(`safety.status.${item.status}`)} />} />
              )) : <Text variant="caption">{t('safety.noReports')}</Text>}
            </Card>

            <Card>
              <Text variant="h3">{t('safety.support')}</Text>
              <SelectField testID="support-category" searchable={false} icon="info" label={t('safety.category')}
                options={SUPPORT_CATEGORIES.map((value) => ({ value, label: t(`safety.categories.${value}`) }))}
                value={category} onChangeValue={setCategory} />
              <TextArea testID="support-message" label={t('safety.message')} placeholder={t('safety.supportPlaceholder')}
                value={message} onChangeValue={setMessage} maxLength={2000} />
              <ImageField testID="support-screenshot" label={t('common.optional', { label: t('report.screenshot') })}
                value={supportShot} onChangeValue={setSupportShot} bucket="reports" aspect={[3, 4]} />
              <Text variant="caption">{t('safety.autoAttached', { version: Constants.expoConfig?.version ?? '', device: Platform.OS })}</Text>
              <Button title={t('safety.sendSupport')} leadingIcon="send" loading={busy} onPress={() => void submitSupport()} testID="btn-support" />
              {data.support.map((item) => (
                <ListItem key={item.id} icon="inbox" title={item.message}
                  subtitle={[t(`safety.categories.${item.category}`), formatDateTime(item.created_at)].join(' · ')}
                  trailing={<Badge label={t(`safety.status.${item.status}`)} />} />
              ))}
            </Card>
          </View>
        ) : null}
      </StateView>
    </Screen>
  );
}
