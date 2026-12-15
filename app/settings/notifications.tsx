import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Card } from '@/components/ui/Card';
import { Switch } from '@/components/ui/Switch';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/useAuth';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

const KEYS = ['prompt', 'answered', 'appreciation', 'nudge', 'meetup', 'circle'] as const;
const LABEL: Record<(typeof KEYS)[number], string> = { prompt: 'profile.notifPrompt', answered: 'profile.notifAnswered', appreciation: 'profile.notifAppreciation', nudge: 'profile.notifNudge', meetup: 'profile.notifMeetup', circle: 'profile.notifCircle' };
const HOURS = ['20:00', '21:00', '22:00', '23:00'];
const WAKE = ['06:00', '07:00', '08:00', '09:00'];

export default function NotificationSettings() {
  const router = useRouter();
  const { profile, session, refresh } = useAuth();
  const prefs = (profile?.notif_prefs ?? {}) as Record<string, boolean>;
  const [quietStart, setQuietStart] = useState((profile?.quiet_start ?? '22:00:00').slice(0, 5));
  const [quietEnd, setQuietEnd] = useState((profile?.quiet_end ?? '08:00:00').slice(0, 5));

  const save = async (patch: Record<string, unknown>) => {
    if (!session) return;
    const { error } = await supabase.from('profiles').update(patch as never).eq('id', session.user.id);
    if (error) toast.error(t('common.genericError'));
    else await refresh();
  };

  return (
    <AuthLayout title={t('profile.notifications')} onBack={() => router.back()} testID="screen-notifications">
      <Card>
        <View style={{ gap: spacing.lg }}>
          {KEYS.map((k) => (
            <Switch key={k} label={t(LABEL[k])} value={prefs[k] !== false} onChange={(v) => void save({ notif_prefs: { ...prefs, [k]: v } })} testID={`switch-${k}`} />
          ))}
        </View>
      </Card>
      <SectionHeader title={t('profile.quiet')} subtitle={t('profile.quietHelper')} />
      <Text variant="label" color="textSecondary">{t('profile.quietStart')}</Text>
      <ChipGroup options={HOURS.map((h) => ({ value: h, label: h }))} value={[quietStart]} max={4} onChangeValue={(v) => { const n = v[v.length - 1]; if (n) { setQuietStart(n); void save({ quiet_start: n }); } }} testID="chips-quiet-start" />
      <Text variant="label" color="textSecondary">{t('profile.quietEnd')}</Text>
      <ChipGroup options={WAKE.map((h) => ({ value: h, label: h }))} value={[quietEnd]} max={4} onChangeValue={(v) => { const n = v[v.length - 1]; if (n) { setQuietEnd(n); void save({ quiet_end: n }); } }} testID="chips-quiet-end" />
    </AuthLayout>
  );
}
