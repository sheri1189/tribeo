import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Localization from 'expo-localization';
import { OnboardingLayout } from '@/features/onboarding/OnboardingLayout';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { Avatar } from '@/components/ui/Avatar';
import { Chip } from '@/components/ui/Chip';
import { Banner } from '@/components/ui/Banner';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useOnboarding, submitOnboarding } from '@/features/onboarding/useOnboarding';
import { useCities, useInterestsCatalog } from '@/features/onboarding/queries';
import { useAuth } from '@/features/auth/useAuth';
import { computeTraits } from '@/features/onboarding/questions';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

function ReviewRow({ title, step, children, router }: { title: string; step: string; children: React.ReactNode; router: ReturnType<typeof useRouter> }) {
  return (
    <Card>
      <SectionHeader title={title} actionLabel={t('onb.edit')} onAction={() => router.push(`/(onboarding)/${step}` as never)} />
      <View style={{ marginTop: spacing.sm }}>{children}</View>
    </Card>
  );
}

export default function Review() {
  const router = useRouter();
  const data = useOnboarding((s) => s.data);
  const refresh = useAuth((s) => s.refresh);
  const cities = useCities();
  const catalog = useInterestsCatalog();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const city = cities.data?.find((c) => c.id === data.cityId);
  const labelOf = (slug: string) => catalog.data?.find((i) => i.slug === slug)?.label ?? slug;

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    const tz = city?.timezone ?? Localization.getCalendars()[0]?.timeZone ?? 'UTC';
    const { error: e } = await submitOnboarding(data, tz, (data.interests ?? []).map(labelOf));
    if (e) {
      setBusy(false);
      setError(t('onb.submitError'));
      return;
    }
    await refresh();
    useOnboarding.getState().reset();
    setBusy(false); // AuthGate sends the user to the main area
  };

  return (
    <OnboardingLayout step={6} title={t('onb.reviewTitle')} subtitle={t('onb.reviewSub')} onNext={submit} nextLabel={t('onb.submit')} loading={busy} testID="screen-onb-review">
      {error ? <Banner tone="error" message={error} /> : null}
      <ReviewRow router={router} title={t('onb.basicsTitle')} step="basics">
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <Avatar avatarKey={data.avatarKey} size={56} />
          <View>
            <Text variant="bodyStrong">{data.firstName}</Text>
            <Text variant="caption" color="textMuted">{city?.name ?? ''}</Text>
          </View>
        </View>
      </ReviewRow>
      <ReviewRow router={router} title={t('onb.typeTitle')} step="circle-type">
        <Text variant="body">{data.circlePref === 'women_only' ? t('onb.womenOnly') : data.circlePref === 'men_only' ? t('onb.menOnly') : t('onb.mixed')}</Text>
      </ReviewRow>
      <ReviewRow router={router} title={t('onb.interestsTitle')} step="interests">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{(data.interests ?? []).map((i) => <Chip key={i} label={labelOf(i)} tone="soft" />)}</View>
        {data.interestText ? <Text variant="caption" color="textMuted" style={{ marginTop: spacing.sm }}>{data.interestText}</Text> : null}
      </ReviewRow>
      <ReviewRow router={router} title={t('onb.personalityTitle')} step="personality">
        <Text variant="caption" color="textMuted">{Object.entries(computeTraits(data.personality ?? {})).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(' · ')}</Text>
      </ReviewRow>
      <ReviewRow router={router} title={t('onb.goalsTitle')} step="goals">
        <Text variant="body">{(data.goals ?? []).join(', ')}</Text>
      </ReviewRow>
    </OnboardingLayout>
  );
}
